import { useEffect } from 'react'
import { useBreakpoint } from '../hooks/useBreakpoint'
import { depthCaption, depthFrameStyle } from '../lib/format'
import { revealElement } from '../lib/scroll'
import type { Axes as AxesT, Circle, Detection, RunResponse } from '../lib/types'
import { Axes } from './Axes'
import { STAGE_TAB_ID, StageTabs, type Stage } from './StageTabs'

/** Dashed ring: the radius was not resolved. Dotted ring: a poor fit. Pixel dashes, not metres. */
const DASHED = '8 5'
const DOTTED = '1.5 4'

interface OverlayProps {
  axes: AxesT
  /** Detections already filtered by the confidence threshold. */
  detections: Detection[]
  selectedId: number | null
  onSelect: (id: number) => void
}

/**
 * Circles on the depth image, in the same metres as axes. The viewBox is the
 * depth frame, so with 1:1 scale a radius_m is a true radius on screen.
 * too_few_picks is left out (the table still lists it).
 */
export function CircleOverlay(p: OverlayProps) {
  const depth = p.axes.depth
  if (!depth || p.axes.x.unit !== 'm') return null
  const across = p.axes.x.max - p.axes.x.min
  const down = depth.max - depth.min
  if (!(across > 0) || !(down > 0)) return null
  const xMin = p.axes.x.min
  const marks = p.detections.flatMap((d) => {
    const mark = d.circle ? circleMark(d.circle, depth.min, depth.max) : null
    return mark ? [{ d, mark }] : []
  })

  return (
    <div className="pipe-overlay" style={{ position: 'absolute', inset: 0 }}>
      <svg
        viewBox={`${xMin} ${depth.min} ${across} ${down}`}
        preserveAspectRatio="none"
        role="group"
        aria-label="Pipe circles"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}
      >
        {marks.map(({ d, mark }) => {
          const selected = d.id === p.selectedId
          return (
            <g
              key={d.id}
              id={`pipe-circle-${d.id}`}
              className="pipe-mark"
              data-status={d.circle?.status}
              data-muted={mark.muted ? 'true' : undefined}
              data-selected={selected ? 'true' : undefined}
              role="button"
              tabIndex={0}
              aria-label={`Detection ${d.id}`}
              aria-pressed={selected}
              style={{ cursor: 'pointer', color: selected ? 'var(--box-selected)' : mark.muted ? 'var(--muted)' : 'var(--box)', opacity: mark.muted ? 0.55 : 1, outline: 'none' }}
              onClick={() => p.onSelect(d.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  p.onSelect(d.id)
                }
              }}
            >
              {mark.hit != null && <circle data-hit="true" cx={mark.x} cy={mark.hit} r={mark.hitR} fill="rgba(0,0,0,0)" stroke="none" />}
              {mark.ring && (
                <circle
                  data-ring="true"
                  cx={mark.x}
                  cy={mark.centre}
                  r={mark.radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={selected ? 3 : 2}
                  strokeDasharray={mark.dash}
                  strokeLinecap={mark.dash ? 'round' : 'butt'}
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {mark.cross != null && (
                <>
                  <line data-cross="h" x1={mark.x - mark.cross} x2={mark.x + mark.cross} y1={mark.centre} y2={mark.centre} stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                  <line data-cross="v" x1={mark.x} x2={mark.x} y1={mark.centre - mark.cross} y2={mark.centre + mark.cross} stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                </>
              )}
              {mark.tick != null && (
                <line data-tick="true" x1={mark.x - mark.tick} x2={mark.x + mark.tick} y1={mark.top} y2={mark.top} stroke="currentColor" strokeWidth={3} strokeLinecap="butt" vectorEffect="non-scaling-stroke" />
              )}
            </g>
          )
        })}
      </svg>
      {marks.map(({ d, mark }) => {
        const selected = d.id === p.selectedId
        // The chip hangs just above the circle. Near the top of the frame it hangs below, so it stays on the image.
        const anchor = mark.ring ? mark.centre - mark.radius : mark.top
        const below = anchor - depth.min < down * 0.12
        const y = below ? (mark.ring ? mark.centre + mark.radius : mark.top) : anchor
        return (
          <button
            key={d.id}
            type="button"
            className={'pipe-tag' + (selected ? ' sel' : '')}
            tabIndex={-1}
            aria-hidden="true"
            style={{
              left: `${((mark.x - xMin) / across) * 100}%`,
              top: `${((y - depth.min) / down) * 100}%`,
              transform: below ? 'translate(-50%, 6px)' : 'translate(-50%, calc(-100% - 6px))',
              opacity: mark.muted ? 0.55 : 1,
            }}
            onClick={() => p.onSelect(d.id)}
          >
            #{d.id}
          </button>
        )
      })}
    </div>
  )
}

interface Mark {
  x: number
  muted: boolean
  dash?: string
  ring: boolean
  centre: number
  radius: number
  cross: number | null
  tick: number | null
  top: number
  /** Centre of the transparent click target, in metres of depth. */
  hit: number | null
  hitR: number
}

/** What to draw for one circle. Null for too_few_picks and for a fit with nothing to place. */
function circleMark(c: Circle, depthMin: number, depthMax: number): Mark | null {
  if (c.status === 'too_few_picks' || c.x_m == null) return null
  const radius = c.radius_m != null && c.radius_m > 0 ? c.radius_m : null
  const centre = c.centre_depth_m
  const ring = radius != null && centre != null
  const tick = c.status === 'radius_unresolved' && c.top_depth_m != null
  if (!ring && !tick) return null
  const acrossHint = Math.max(depthMax - depthMin, 0.1)
  const arm = ring ? Math.min(radius * 0.45, acrossHint * 0.04) : 0
  const top = c.top_depth_m ?? centre ?? depthMin
  return {
    x: c.x_m,
    muted: c.status === 'poor_fit',
    dash: c.status === 'radius_unresolved' ? DASHED : c.status === 'poor_fit' ? DOTTED : undefined,
    ring,
    centre: centre ?? top,
    radius: radius ?? 0,
    cross: ring && arm > 0 ? arm : null,
    tick: tick ? acrossHint * 0.04 : null,
    top,
    hit: ring ? centre : top,
    hitR: ring ? Math.max(radius, acrossHint * 0.03) : acrossHint * 0.04,
  }
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/
const dataUrl = (b64: string | null | undefined) => (b64 && BASE64.test(b64) ? `data:image/png;base64,${b64}` : null)

interface LocationProps {
  result: RunResponse
  stage: Stage
  onStage: (s: Stage) => void
  /** False in detector mode: the Preprocessing tab stays disabled. */
  preprocessing: boolean
  /** False before Run detection: the Detections tab stays disabled. */
  detected: boolean
  /** False when the run has no depth axis. */
  depth: boolean
  /** False hides Depth and Migration. Pipe location is this view, so it stays. */
  showDepth?: boolean
  shown: Detection[]
  selectedId: number | null
  /** Set when the selection came from the table or a card: scroll the circle into view. */
  scrollToId: number | null
  onSelect: (id: number) => void
}

/**
 * Pipe location: the depth view at 1:1 (the same frame as the Depth tab) with
 * the circle overlay on the migrated-free processed image.
 */
export function PipeLocation(p: LocationProps) {
  const phone = useBreakpoint() === 'phone'
  const axes = p.result.axes
  const w = p.result.input.width_px
  const h = p.result.input.height_px
  const { scroll, frameWidth, aspect } = depthFrameStyle(axes, true, w, h)
  const src = dataUrl(p.result.images.processed_png)

  useEffect(() => {
    if (p.scrollToId != null) revealElement(document.getElementById(`pipe-circle-${p.scrollToId}`))
  }, [p.scrollToId])

  const caption = {
    display: 'flex',
    gap: 12,
    flexWrap: 'wrap' as const,
    marginTop: phone ? 22 : 26,
    fontSize: phone ? 11 : 12,
    color: 'var(--muted)',
  }

  return (
    <section
      id="viewer"
      className="viewer"
      aria-label="Radargram viewer"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12 }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          padding: '6px 16px',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <StageTabs
          stage={p.stage}
          onStage={p.onStage}
          preprocessing={p.preprocessing}
          detections={p.detected}
          depth={p.depth}
          showDepth={p.showDepth !== false}
          showMigration={p.showDepth !== false}
          pipes
          controls="radargram"
        />
      </div>
      <figure
        id="radargram"
        role="tabpanel"
        aria-labelledby={STAGE_TAB_ID + p.stage}
        className="radargram"
        style={{ margin: 0, padding: phone ? (scroll ? '8px 8px 8px' : '8px 36px 8px') : '16px 56px 40px 56px', position: 'relative' }}
      >
        <div className={scroll ? 'rg-scroll scroll' : undefined}>
          <div style={{ position: 'relative', width: frameWidth, margin: scroll ? 0 : '0 auto', flex: '0 0 auto' }}>
            <div style={{ position: 'relative', aspectRatio: aspect, borderRadius: 4, overflow: 'hidden', background: '#7d7d7d' }}>
              {src ? (
                <img className="radargram-img" src={src} alt={`Processed B-scan radargram with pipe circles, ${w} × ${h} px`} draggable={false} />
              ) : (
                <div className="placeholder" role="status">
                  <span>The processed image was not returned for this run</span>
                </div>
              )}
            </div>
            <CircleOverlay axes={axes} detections={p.shown} selectedId={p.selectedId} onSelect={p.onSelect} />
            <Axes axes={axes} compact={phone} vertical="depth" />
          </div>
        </div>
        {axes.depth && <figcaption style={caption}>{depthCaption(axes.depth.velocity_m_ns)}</figcaption>}
      </figure>
    </section>
  )
}
