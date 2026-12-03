/** Number formatting and units. */
import { epsRFromVelocity } from './metadata'
import type { Axes } from './types'

export const DASH = '—'

export function fixed(value: number | null | undefined, digits: number): string {
  return value == null || !Number.isFinite(value) ? DASH : value.toFixed(digits)
}

export function conf(value: number): string {
  return value.toFixed(2)
}

export function shortRev(rev: string | null | undefined): string {
  if (!rev) return DASH
  return /^[0-9a-f]{12,}$/i.test(rev) ? rev.slice(0, 7) : rev
}

export function megabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`
}

/** "12 ms" below a second, "1.4 s" above. */
export function duration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`
}

/** YYYY-MM-DD in local time. */
export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** File-name-safe stem: no extension, only [A-Za-z0-9_-], at most 60 chars. */
export function safeStem(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const stem = base.replace(/\.[^.]*$/, '')
  const safe = stem.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60)
  return safe || 'input'
}

export interface Tick {
  value: number
  label: string
  /** 0–100, position along the axis */
  pct: number
}

/** About `target` evenly spaced ticks on a 1-2-5 step between min and max. */
export function niceTicks(min: number, max: number, target = 6): Tick[] {
  const span = max - min
  if (!(span > 0) || !Number.isFinite(span)) return []
  const raw = span / Math.max(1, target - 1)
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9) + (step / mag === 2.5 ? 1 : 0))
  const ticks: Tick[] = []
  const first = Math.ceil(min / step - 1e-9) * step
  for (let v = first; v <= max + step * 1e-9; v += step) {
    const value = Number(v.toFixed(10))
    ticks.push({ value, label: value.toFixed(digits), pct: ((value - min) / span) * 100 })
  }
  return ticks
}

export const AXIS_LABEL = {
  m: 'Distance (m)',
  trace: 'Trace',
  ns: 'Two-way time (ns)',
  sample: 'Sample',
} as const

export function axisTitles(axes: Axes) {
  return { x: AXIS_LABEL[axes.x.unit], y: AXIS_LABEL[axes.y.unit] }
}

/**
 * Caption for the depth tab. εr is the one that belongs to this velocity
 * (v = 0.299792458 / √εr), so the number matches the axis the server drew.
 * "v = 0.110 m/ns (εr 7.4), constant velocity, approximate"
 */
export function depthCaption(velocity_m_ns: number): string {
  const eps = epsRFromVelocity(velocity_m_ns)
  return `v = ${velocity_m_ns.toFixed(3)} m/ns (εr ${eps.toFixed(1)}), constant velocity, approximate`
}

/**
 * Width ÷ height so 1 m across the profile equals 1 m of depth on screen.
 * Null when either span is missing or not positive.
 */
export function depthAspect(xMin: number, xMax: number, depthMin: number, depthMax: number): number | null {
  const across = xMax - xMin
  const down = depthMax - depthMin
  if (!(across > 0) || !(down > 0) || !Number.isFinite(across) || !Number.isFinite(down)) return null
  return across / down
}

/** A profile wider than this (metres across / metres down) scrolls sideways instead of shrinking. */
const WIDE = 2
/** Image height while a long 1:1 profile scrolls sideways. */
const SCROLL_H = 'min(50dvh, 360px)'

/**
 * Frame for the depth image. 1:1 uses the physical aspect and scrolls when the
 * profile is long; otherwise the frame is the image's own pixel aspect, fitted
 * to the panel.
 */
export function depthFrameStyle(
  axes: Axes,
  equalScale: boolean,
  widthPx: number,
  heightPx: number,
): { scroll: boolean; frameWidth: string; aspect: string } {
  const physical = axes.x.unit === 'm' && axes.depth && equalScale ? depthAspect(axes.x.min, axes.x.max, axes.depth.min, axes.depth.max) : null
  const aspectNum = physical ?? (heightPx > 0 ? widthPx / heightPx : 1)
  const scroll = physical != null && aspectNum > WIDE
  const frameWidth = scroll ? `calc(${SCROLL_H} * ${aspectNum})` : `min(100%, calc(62vh * ${aspectNum}))`
  const aspect = physical != null && axes.depth ? `${axes.x.max - axes.x.min} / ${axes.depth.max - axes.depth.min}` : `${widthPx} / ${heightPx}`
  return { scroll, frameWidth, aspect }
}
