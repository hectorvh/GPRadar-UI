import type { CSSProperties } from 'react'
import { DASH, depthFrameStyle, fixed } from '../lib/format'
import { epsRFromVelocity } from '../lib/metadata'
import type { Axes as AxesT, Detection, MigratedFocus, RunResponse } from '../lib/types'
import { Axes } from './Axes'
import { BoxOverlay } from './BoxOverlay'

/** A focus this far from the circle top (m) is marked for a second look at εr. */
export const FOCUS_CHECK_M = 0.1

export const MIGRATION_HELP =
  'Hyperbolas should collapse to compact spots at the circle tops. Still open hyperbolas: εr too high (velocity too slow). Upward smiles: εr too low (velocity too fast).'

const NO_MIGRATION = 'Migration was not run'

/**
 * Tooltip while the Migration tab is disabled, or null when migrated_png is present.
 * The words are the server's own "migration skipped" warning when it sent one.
 */
// Shared with the viewer tab and the page. Not a component.
// eslint-disable-next-line react-refresh/only-export-components
export function migrationTabTitle(result: RunResponse | null): string | null {
  if (result?.images.migrated_png) return null
  const warning = result?.warnings.find((w) => w.startsWith('migration skipped:'))
  return warning ?? NO_MIGRATION
}

/**
 * Whether this result asked for migration. A 1.1 response has no field for it,
 * so the checkbox stays on (the 2.0 default). An explicit "no" is a 2.0 result
 * with neither an image nor a skip warning.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function migrationChoice(result: RunResponse): boolean {
  if (result.images.migrated_png) return true
  if (result.warnings.some((w) => w.startsWith('migration skipped:'))) return true
  const major = Number(/^(\d+)/.exec(result.api_version)?.[1])
  return !Number.isFinite(major) || major < 2
}

/**
 * Caption under the migrated image.
 * "Migrated after detection with v = 0.110 m/ns (εr 7.4); constant velocity, zero offset assumed."
 */
// eslint-disable-next-line react-refresh/only-export-components
export function migrationCaption(velocity_m_ns: number): string {
  const eps = epsRFromVelocity(velocity_m_ns)
  return `Migrated after detection with v = ${velocity_m_ns.toFixed(3)} m/ns (εr ${eps.toFixed(1)}); constant velocity, zero offset assumed.`
}

/** Metres between the circle top and the migrated focus. Null when either point is missing. */
// eslint-disable-next-line react-refresh/only-export-components
export function focusDistance_m(
  x_m: number | null | undefined,
  top_depth_m: number | null | undefined,
  focus: MigratedFocus | null | undefined,
): number | null {
  if (x_m == null || top_depth_m == null || focus == null) return null
  const parts = [x_m, top_depth_m, focus.x_m, focus.depth_m]
  if (!parts.every((n) => Number.isFinite(n))) return null
  return Math.hypot(focus.x_m - x_m, focus.depth_m - top_depth_m)
}

interface ToolsProps {
  equalScale: boolean
  onEqualScale: (on: boolean) => void
  /** False when the horizontal axis is traces: 1 m across is not known. */
  metres: boolean
  showBoxes: boolean
  onShowBoxes: (on: boolean) => void
  showTops: boolean
  onShowTops: (on: boolean) => void
}

/** 1:1 scale, faint detection boxes, and circle-top markers. Both overlays start on. */
export function MigrationTools(p: ToolsProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      <Check label="1:1 scale" checked={p.metres && p.equalScale} disabled={!p.metres} onChange={p.onEqualScale} />
      <Check label="Detection boxes" checked={p.showBoxes} onChange={p.onShowBoxes} />
      <Check label="Circle tops" checked={p.showTops} onChange={p.onShowTops} />
    </div>
  )
}

function Check({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

interface Props {
  src: string | null
  axes: AxesT
  phone: boolean
  equalScale: boolean
  showBoxes: boolean
  showTops: boolean
  detections: Detection[]
  selectedId: number | null
  onSelect: (id: number) => void
  widthPx: number
  heightPx: number
  /** Velocity for the caption when the depth axis did not carry one. */
  velocity_m_ns: number | null
  missing: string
}

/**
 * Migrated radargram on the depth axis. The frame and the axis are the Depth
 * tab's: 1:1 uses the same physical aspect and the same sideways scroll.
 */
export function MigrationView(p: Props) {
  const { scroll, frameWidth, aspect } = depthFrameStyle(p.axes, p.equalScale, p.widthPx, p.heightPx)
  const depth = p.axes.depth
  const across = p.axes.x.max - p.axes.x.min
  const down = depth ? depth.max - depth.min : 0
  const caption: CSSProperties = {
    display: 'flex',
    gap: 12,
    flexWrap: 'wrap',
    marginTop: p.phone ? 22 : 26,
    fontSize: p.phone ? 11 : 12,
    color: 'var(--muted)',
  }
  const velocity = depth?.velocity_m_ns ?? p.velocity_m_ns

  return (
    <>
      <div className={scroll ? 'rg-scroll scroll' : undefined}>
        <div style={{ position: 'relative', width: frameWidth, margin: scroll ? 0 : '0 auto', flex: '0 0 auto' }}>
          <div style={{ position: 'relative', aspectRatio: aspect, borderRadius: 4, overflow: 'hidden', background: '#7d7d7d' }}>
            {p.src ? (
              <img className="radargram-img" src={p.src} alt="Migrated B-scan radargram with a depth axis" draggable={false} />
            ) : (
              <div className="placeholder" role="status">
                <span>{p.missing}</span>
              </div>
            )}
          </div>
          {p.showBoxes && (
            <div data-faint="true" style={{ position: 'absolute', inset: 0, opacity: 0.35 }}>
              <BoxOverlay detections={p.detections} selectedId={p.selectedId} onSelect={p.onSelect} />
            </div>
          )}
          {p.showTops && depth && across > 0 && down > 0 && p.axes.x.unit === 'm' && (
            <FocusMarkers axes={p.axes} detections={p.detections} />
          )}
          <Axes axes={p.axes} compact={p.phone} vertical="depth" />
        </div>
      </div>
      {velocity != null && Number.isFinite(velocity) && <figcaption style={caption}>{migrationCaption(velocity)}</figcaption>}
      <p style={{ ...caption, marginTop: 8 }}>{MIGRATION_HELP}</p>
      <FocusTable detections={p.detections} />
    </>
  )
}

function FocusMarkers({ axes, detections }: { axes: AxesT; detections: Detection[] }) {
  const depth = axes.depth
  if (!depth) return null
  const across = axes.x.max - axes.x.min
  const down = depth.max - depth.min
  return (
    <svg
      viewBox={`${axes.x.min} ${depth.min} ${across} ${down}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none' }}
    >
      {detections.map((d) => {
        const c = d.circle
        if (!c) return null
        return (
          <g key={d.id} data-detection={d.id}>
            {c.x_m != null && c.top_depth_m != null && (
              <circle data-marker="top" cx={c.x_m} cy={c.top_depth_m} r={down * 0.012} fill="none" stroke="var(--box)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            )}
            {c.migrated_focus && (
              <path
                data-marker="focus"
                d={plus(c.migrated_focus.x_m, c.migrated_focus.depth_m, down * 0.018)}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </g>
        )
      })}
    </svg>
  )
}

/** A plus centred on the focus, in metres, so it sits next to the circle-top ring. */
function plus(x: number, y: number, arm: number): string {
  return `M ${x - arm} ${y} H ${x + arm} M ${x} ${y - arm} V ${y + arm}`
}

function FocusTable({ detections }: { detections: Detection[] }) {
  const rows = detections.filter((d) => d.circle)
  return (
    <div style={{ overflowX: 'auto', marginTop: 8 }}>
      <table className="det">
        <thead>
          <tr>
            <th scope="col">ID</th>
            <th scope="col">Circle top (m)</th>
            <th scope="col">Migrated focus (m)</th>
            <th scope="col">Distance (m)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => {
            const c = d.circle!
            const distance = focusDistance_m(c.x_m, c.top_depth_m, c.migrated_focus)
            // Compare the millimetres the table shows, so 0.100 m is not flagged.
            const check = distance != null && Math.round(distance * 1000) / 1000 > FOCUS_CHECK_M
            return (
              <tr key={d.id} data-check={check ? 'true' : undefined}>
                <td>#{d.id}</td>
                <td className="mono" data-field="top">
                  {point(c.x_m, c.top_depth_m)}
                </td>
                <td className="mono" data-field="focus">
                  {c.migrated_focus ? point(c.migrated_focus.x_m, c.migrated_focus.depth_m) : DASH}
                </td>
                <td className="mono" data-field="distance">
                  {distance == null ? DASH : fixed(distance, 3)}
                  {check && <span data-field="check"> check εr</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function point(x: number | null, depth: number | null): string {
  if (x == null || depth == null) return DASH
  return `${fixed(x, 3)}, ${fixed(depth, 3)}`
}
