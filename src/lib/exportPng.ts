/**
 * Annotated PNG made in the browser: the tab on screen (its image, axes and overlay) + footer.
 * Input and Preprocessing: the image on the time axis. Detections: boxes and labels.
 * Depth: the processed image on the depth axis. Migration: the migrated image with faint
 * boxes, circle tops and migrated foci. Pipe location: the fitted circles.
 */
import { filterByThreshold } from './detections'
import { AXIS_LABEL, conf, depthAspect, depthCaption, fixed, niceTicks, shortRev } from './format'
import type { Axes, Circle, Detection, RunResponse } from './types'

const INK = '#00293A'
const MUTED = '#4A5F69'
const BG = '#FFFFFF'
const BOX = '#F28C28'
const FOCUS = '#00737E'
const LABEL_INK = '#1A1A1A'
const MONO = '"JetBrains Mono", ui-monospace, monospace'
const SANS = '"Inter Variable", Inter, system-ui, sans-serif'

/** The viewer's tabs (StageTabs' Stage). */
export type PngStage = 'input' | 'preprocessing' | 'detections' | 'migration' | 'depth' | 'pipes'

const TAB_LABEL: Record<PngStage, string> = {
  input: 'Input',
  preprocessing: 'Preprocessing',
  detections: 'Detections',
  migration: 'Migration',
  depth: 'Depth',
  pipes: 'Pipe location',
}

/** What one tab's PNG is made of. */
export interface PngPlan {
  /** The tab drawn: the one asked for, or the viewer's fallback when that tab cannot show. */
  stage: PngStage
  image: 'raw' | 'processed' | 'migrated'
  /** Left axis: two-way time (with depth on the right when known) or depth. */
  vertical: 'time' | 'depth'
  /** 1 m across equals 1 m down (depth axis with metres across), as the tab opens. */
  equalScale: boolean
  overlay: 'none' | 'boxes' | 'faint' | 'circles'
}

/** True when a depth view can be drawn at 1:1: metres across and a depth span. */
function metresAndDepth(axes: Axes): boolean {
  return axes.x.unit === 'm' && !!axes.depth && depthAspect(axes.x.min, axes.x.max, axes.depth.min, axes.depth.max) != null
}

/**
 * The tab the viewer shows for `stage`, and how to draw it. Same fallback as the viewer:
 * a tab that cannot open goes to Detections (or Preprocessing / Input before detection).
 * The Depth and Migration toggles are drawn as each tab opens: 1:1 when the x axis is
 * metres; Depth without boxes; Migration with faint boxes and markers.
 */
export function pngPlan(result: RunResponse, stage: PngStage, detected = true, circles = true): PngPlan {
  const full = result.mode === 'full'
  const depth = !!result.axes.depth
  const fallback: PngStage = detected ? 'detections' : full ? 'preprocessing' : 'input'
  const blocked =
    (stage === 'preprocessing' && !full) ||
    (stage === 'detections' && !detected) ||
    (stage === 'depth' && !depth) ||
    (stage === 'migration' && !result.images.migrated_png) ||
    (stage === 'pipes' && (!circles || !detected || !metresAndDepth(result.axes)))
  const shown = blocked ? fallback : stage
  const equal = metresAndDepth(result.axes)
  switch (shown) {
    case 'input':
      return { stage: shown, image: 'raw', vertical: 'time', equalScale: false, overlay: 'none' }
    case 'preprocessing':
      return { stage: shown, image: 'processed', vertical: 'time', equalScale: false, overlay: 'none' }
    case 'detections':
      return { stage: shown, image: 'processed', vertical: 'time', equalScale: false, overlay: 'boxes' }
    case 'depth':
      return { stage: shown, image: 'processed', vertical: 'depth', equalScale: equal, overlay: 'none' }
    case 'migration':
      return { stage: shown, image: 'migrated', vertical: 'depth', equalScale: equal, overlay: 'faint' }
    case 'pipes':
      return { stage: shown, image: 'processed', vertical: 'depth', equalScale: true, overlay: 'circles' }
  }
}

/** Base64 of the plan's image; the input tab of a detector run is the processed image itself. */
function imageOf(result: RunResponse, plan: PngPlan): string {
  const { images } = result
  const b64 =
    plan.image === 'migrated'
      ? images.migrated_png
      : plan.image === 'raw'
        ? (images.raw_png ?? (result.mode === 'detector' ? images.processed_png : null))
        : images.processed_png
  if (!b64) throw new Error(`the ${TAB_LABEL[plan.stage]} image was not returned for this run`)
  return b64
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('could not decode the image'))
    img.src = src
  })
}

/**
 * The tab `stage` as a PNG. Without a stage: Detections (the project zip).
 * `detected`: false between Run processing and Run detection.
 */
export async function annotatedPng(result: RunResponse, threshold: number, stage: PngStage = 'detections', detected = true, circles = true): Promise<Blob> {
  const plan = pngPlan(result, stage, detected, circles)
  const img = await loadImage(`data:image/png;base64,${imageOf(result, plan)}`)
  await Promise.all([document.fonts.load(`500 11px ${MONO}`), document.fonts.load(`500 12px ${SANS}`)]).catch(() => {})

  const w = img.naturalWidth
  const h = img.naturalHeight
  const { axes } = result
  const depthAxis = plan.vertical === 'depth' ? axes.depth : null
  // Native pixels, enlarged by a whole factor so labels stay legible on small (224 px) images.
  const scale = Math.max(1, Math.floor(900 / Math.max(w, h)))
  let iw = w * scale
  let ih = h * scale
  const aspect = plan.equalScale && axes.depth ? depthAspect(axes.x.min, axes.x.max, axes.depth.min, axes.depth.max) : null
  if (aspect != null) {
    // 1:1: the width stays, the height follows the metres (at most 1200 px; then narrower).
    ih = Math.max(1, Math.round(iw / aspect))
    if (ih > 1200) {
      ih = 1200
      iw = Math.max(1, Math.round(ih * aspect))
    }
  }
  const L = 64
  const R = plan.vertical === 'time' && axes.depth ? 64 : 20
  const T = 32
  const B = 48
  const F = 30
  const canvas = document.createElement('canvas')
  canvas.width = L + iw + R
  canvas.height = T + ih + B + F
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas 2D context unavailable')

  ctx.fillStyle = BG
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingEnabled = aspect == null
  ctx.drawImage(img, L, T, iw, ih)
  ctx.strokeStyle = MUTED
  ctx.lineWidth = 1
  ctx.strokeRect(L - 0.5, T - 0.5, iw + 1, ih + 1)

  // Axes
  ctx.font = `400 11px ${MONO}`
  ctx.fillStyle = MUTED
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'right'
  const left = depthAxis ? niceTicks(depthAxis.min, depthAxis.max) : niceTicks(axes.y.min, axes.y.max)
  for (const t of left) {
    const y = T + (t.pct / 100) * ih
    ctx.fillText(t.label, L - 8, y)
    ctx.fillRect(L - 4, Math.round(y), 4, 1)
  }
  if (plan.vertical === 'time' && axes.depth) {
    ctx.textAlign = 'left'
    for (const t of niceTicks(axes.depth.min, axes.depth.max)) {
      const y = T + (t.pct / 100) * ih
      ctx.fillText(t.label, L + iw + 8, y)
      ctx.fillRect(L + iw, Math.round(y), 4, 1)
    }
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  for (const t of niceTicks(axes.x.min, axes.x.max)) {
    const x = L + (t.pct / 100) * iw
    ctx.fillText(t.label, x, T + ih + 6)
    ctx.fillRect(Math.round(x), T + ih, 1, 4)
  }
  ctx.font = `500 11px ${SANS}`
  ctx.textAlign = 'left'
  const titles = depthAxis
    ? [`↕ Depth (m)`, `→ ${AXIS_LABEL[axes.x.unit]}`, depthCaption(depthAxis.velocity_m_ns)]
    : [`↕ ${AXIS_LABEL[axes.y.unit]}`, `→ ${AXIS_LABEL[axes.x.unit]}`]
  if (!depthAxis && axes.depth) titles.push(`Depth (m, approx.) at v = ${fixed(axes.depth.velocity_m_ns, 2)} m/ns`)
  ctx.fillText(titles.join('   ·   '), L, T + ih + 26)

  // Overlay
  const shown = filterByThreshold(result.detections, threshold)
  const frame = { L, T, iw, ih }
  if (plan.overlay === 'boxes') drawBoxes(ctx, shown, frame, true)
  if (plan.overlay === 'faint') {
    ctx.globalAlpha = 0.35
    drawBoxes(ctx, shown, frame, false)
    ctx.globalAlpha = 1
    if (circles && axes.x.unit === 'm' && axes.depth) drawMarkers(ctx, shown, axes, frame)
  }
  if (circles && plan.overlay === 'circles' && axes.depth) drawCircles(ctx, shown, axes, frame)

  // Footer
  ctx.fillStyle = INK
  ctx.font = `500 12px ${SANS}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(
    `GPRadar · ${TAB_LABEL[plan.stage]} · model ${shortRev(result.model.revision)} · conf ≥ ${conf(threshold)} · prototype, verify independently`,
    L,
    canvas.height - F / 2,
  )

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))), 'image/png'),
  )
}

interface Frame {
  L: number
  T: number
  iw: number
  ih: number
}

/** Detection boxes (box_norm, so they follow a 1:1 frame too), with "#id conf" labels when asked. */
function drawBoxes(ctx: CanvasRenderingContext2D, shown: Detection[], f: Frame, labels: boolean) {
  ctx.lineWidth = 2
  ctx.font = `500 11px ${MONO}`
  ctx.textBaseline = 'middle'
  for (const d of shown) {
    const b = d.box_norm
    const x = f.L + b.x_min * f.iw
    const y = f.T + b.y_min * f.ih
    ctx.strokeStyle = BOX
    ctx.strokeRect(x, y, (b.x_max - b.x_min) * f.iw, (b.y_max - b.y_min) * f.ih)
    if (!labels) continue
    const text = `#${d.id} ${conf(d.confidence)}`
    const tw = ctx.measureText(text).width + 12
    const ly = Math.max(0, y - 20)
    ctx.fillStyle = BOX
    ctx.fillRect(x - 1, ly, tw, 18)
    ctx.fillStyle = LABEL_INK
    ctx.textAlign = 'left'
    ctx.fillText(text, x + 5, ly + 9)
  }
}

/** Metres across and metres of depth → canvas pixels. */
function toPx(axes: Axes, f: Frame) {
  const depth = axes.depth!
  const across = axes.x.max - axes.x.min
  const down = depth.max - depth.min
  return {
    x: (x_m: number) => f.L + ((x_m - axes.x.min) / across) * f.iw,
    y: (depth_m: number) => f.T + ((depth_m - depth.min) / down) * f.ih,
    perM: f.ih / down,
  }
}

/** Migration: a ring at each circle top, a plus at each migrated focus (as on screen). */
function drawMarkers(ctx: CanvasRenderingContext2D, shown: Detection[], axes: Axes, f: Frame) {
  const px = toPx(axes, f)
  const ring = Math.max(3, f.ih * 0.012)
  const arm = Math.max(4, f.ih * 0.018)
  ctx.lineWidth = 2
  for (const d of shown) {
    const c = d.circle
    if (!c) continue
    if (c.x_m != null && c.top_depth_m != null) {
      ctx.strokeStyle = BOX
      ctx.beginPath()
      ctx.arc(px.x(c.x_m), px.y(c.top_depth_m), ring, 0, Math.PI * 2)
      ctx.stroke()
    }
    if (c.migrated_focus) {
      const x = px.x(c.migrated_focus.x_m)
      const y = px.y(c.migrated_focus.depth_m)
      ctx.strokeStyle = FOCUS
      ctx.beginPath()
      ctx.moveTo(x - arm, y)
      ctx.lineTo(x + arm, y)
      ctx.moveTo(x, y - arm)
      ctx.lineTo(x, y + arm)
      ctx.stroke()
    }
  }
}

/**
 * Pipe location: the fitted circles, drawn like the overlay on screen. Solid: ok;
 * dotted and faded: poor fit; dashed, or a tick at the top: radius unresolved.
 * too_few_picks is left out.
 */
function drawCircles(ctx: CanvasRenderingContext2D, shown: Detection[], axes: Axes, f: Frame) {
  const px = toPx(axes, f)
  const tick = Math.max(6, f.iw * 0.02)
  ctx.font = `600 12px ${SANS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const d of shown) {
    const c = d.circle
    if (!c || c.status === 'too_few_picks' || c.x_m == null) continue
    const ring = c.radius_m != null && c.radius_m > 0 && c.centre_depth_m != null
    const unresolved = c.status === 'radius_unresolved' && c.top_depth_m != null
    if (!ring && !unresolved) continue
    ctx.globalAlpha = c.status === 'poor_fit' ? 0.55 : 1
    ctx.strokeStyle = BOX
    ctx.lineWidth = 2
    ctx.setLineDash(dashOf(c))
    const x = px.x(c.x_m)
    let labelY: number
    if (ring) {
      const r = c.radius_m! * px.perM
      const cy = px.y(c.centre_depth_m!)
      ctx.beginPath()
      ctx.arc(x, cy, Math.max(1, r), 0, Math.PI * 2)
      ctx.stroke()
      labelY = cy - r - 10
    } else {
      const top = px.y(c.top_depth_m!)
      ctx.setLineDash([])
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(x - tick, top)
      ctx.lineTo(x + tick, top)
      ctx.stroke()
      labelY = top - 10
    }
    ctx.setLineDash([])
    ctx.fillStyle = BOX
    ctx.fillText(`#${d.id}`, x, Math.max(f.T + 8, labelY))
    ctx.globalAlpha = 1
  }
}

function dashOf(c: Circle): number[] {
  if (c.status === 'radius_unresolved') return [8, 5]
  if (c.status === 'poor_fit') return [1.5, 4]
  return []
}
