import { useEffect } from 'react'
import { epsRFromVelocity } from '../lib/metadata'
import { DASH, fixed } from '../lib/format'
import { revealElement } from '../lib/scroll'
import type { CircleStatus, Detection, RunResponse } from '../lib/types'
import { ConfBar } from './DetectionParts'
import { DownloadIcon } from './icons'

/** Fitted εr further than this from the εr used (relative) is flagged. */
const EPS_DIFF = 0.2

const STATUS_WORD: Record<CircleStatus, string> = {
  ok: 'Good fit',
  poor_fit: 'Poor fit',
  radius_unresolved: 'Radius unresolved',
  too_few_picks: 'Too few picks',
}

/** Metres in the pipe table: three decimals, so a small radius std is still visible. */
const M_DIGITS = 3

export interface PipeRow {
  id: number
  confidence: number
  x: string
  top: string
  centre: string
  radius: string
  rms: string
  /** Fitted εr, one decimal, or a dash when the fit gave no velocity. */
  eps: string
  /** True when fitted εr differs from the εr used by more than 20%. */
  epsHint: boolean
  status: string
  /** The fit's own short reason, when it gave one. */
  reason: string | null
}

function epsOf(velocity_m_ns: number | null | undefined): number | null {
  if (velocity_m_ns == null || !(velocity_m_ns > 0)) return null
  return epsRFromVelocity(velocity_m_ns)
}

/**
 * One table row for a detection that has a circle. Null when it has none.
 * Fitted εr comes from fitted_velocity_m_ns. The εr used is the circle's own
 * velocity, or the depth axis velocity when the circle did not record one.
 */
// Shared with the phone cards and the tests; not a component.
// eslint-disable-next-line react-refresh/only-export-components
export function pipeRow(d: Detection, depthVelocity_m_ns: number | null): PipeRow | null {
  const c = d.circle
  if (!c) return null
  const used = epsOf(c.velocity_m_ns ?? depthVelocity_m_ns)
  const fitted = epsOf(c.fitted_velocity_m_ns)
  const radius =
    c.radius_m == null ? DASH : c.radius_std_m == null ? fixed(c.radius_m, M_DIGITS) : `${fixed(c.radius_m, M_DIGITS)} ± ${fixed(c.radius_std_m, M_DIGITS)}`
  return {
    id: d.id,
    confidence: d.confidence,
    x: fixed(c.x_m, M_DIGITS),
    top: fixed(c.top_depth_m, M_DIGITS),
    centre: fixed(c.centre_depth_m, M_DIGITS),
    radius,
    rms: fixed(c.rms_ns, 2),
    eps: fitted == null ? DASH : fitted.toFixed(1),
    epsHint: used != null && fitted != null && Math.abs(fitted - used) / used > EPS_DIFF,
    status: STATUS_WORD[c.status],
    reason: c.reason ?? null,
  }
}

function pipeRows(shown: Detection[], depthVelocity_m_ns: number | null): PipeRow[] {
  return shown.flatMap((d) => {
    const row = pipeRow(d, depthVelocity_m_ns)
    return row ? [row] : []
  })
}

function needs(parts: string[]): string {
  if (parts.length <= 1) return `Needs ${parts[0]}`
  if (parts.length === 2) return `Needs ${parts[0]} and ${parts[1]}`
  return `Needs ${parts[0]}, ${parts[1]} and ${parts[2]}`
}

/**
 * Why the Pipe location tab is disabled, or null when it can open.
 * A circle above the threshold is not enough on its own: the depth view needs
 * metres across and a depth axis, and an older API never fitted circles.
 */
// Shared with App, which decides whether the tab can open.
// eslint-disable-next-line react-refresh/only-export-components
export function pipeTabReason(supportsCircles: boolean, result: RunResponse | null, shown: Detection[]): string | null {
  if (!supportsCircles) return 'older API'
  const missing: string[] = []
  if (!result || result.metadata.eps_r?.value == null) missing.push('εr')
  if (!result || result.axes.x.unit !== 'm') missing.push('spacing')
  if (!result || !result.axes.depth) missing.push('time window')
  const ready = !!result && result.axes.x.unit === 'm' && !!result.axes.depth && shown.some((d) => d.circle)
  if (ready) return null
  if (missing.length) return needs(missing)
  return 'No detection above the confidence threshold has a circle'
}

/** Shown under the table and the phone cards. */
export const PIPE_NOTE =
  'Circles assume one constant velocity. Radius is unreliable for targets much smaller than the wavelength; the top depth is the robust value.'

interface Props {
  shown: Detection[]
  /** axes.depth.velocity_m_ns, used when a circle did not record the velocity. */
  depthVelocity_m_ns: number | null
  selectedId: number | null
  /** Set when the selection came from a circle: scroll the row into view. */
  scrollToId: number | null
  onSelect: (id: number) => void
  /** The same exports as the detections table; the PNG is the Pipe location tab. */
  onCsv: () => void
  onPng: () => void
  exporting: boolean
}

/** Fitted circles on desktop: one row per detection above the threshold that has a circle. */
export function PipeTable(p: Props) {
  const rows = pipeRows(p.shown, p.depthVelocity_m_ns)

  useEffect(() => {
    if (p.scrollToId != null) revealElement(document.getElementById(`pipe-row-${p.scrollToId}`))
  }, [p.scrollToId])

  return (
    <section aria-label="Pipe location" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          padding: '12px 16px',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
          Pipe location <span style={{ color: 'var(--muted)', fontWeight: 400 }}>· {rows.length}</span>
        </h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={p.onCsv}>
            <DownloadIcon />
            CSV
          </button>
          <button type="button" className="btn" disabled={p.exporting} onClick={p.onPng} aria-busy={p.exporting}>
            <DownloadIcon />
            Annotated PNG
          </button>
        </div>
      </div>
      <div style={{ overflowX: 'auto', position: 'relative' }}>
        <table className="det">
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Confidence</th>
              <th scope="col">x (m)</th>
              <th scope="col">Top depth (m)</th>
              <th scope="col">Centre depth (m)</th>
              <th scope="col">Radius (m) ± std</th>
              <th scope="col">Fit RMS (ns)</th>
              <th scope="col">Fitted εr</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} id={`pipe-row-${row.id}`} className={row.id === p.selectedId ? 'sel' : ''}>
                <td>
                  <button type="button" className="rowbtn" onClick={() => p.onSelect(row.id)} aria-label={`Select detection ${row.id}`} aria-pressed={row.id === p.selectedId}>
                    #{row.id}
                  </button>
                </td>
                <td>
                  <ConfBar value={row.confidence} />
                </td>
                <td className="mono" data-field="x">
                  {row.x}
                </td>
                <td className="mono" data-field="top">
                  {row.top}
                </td>
                <td className="mono" data-field="centre">
                  {row.centre}
                </td>
                <td className="mono" data-field="radius">
                  {row.radius}
                </td>
                <td className="mono" data-field="rms">
                  {row.rms}
                </td>
                <td className="mono" data-field="eps">
                  {row.eps}
                  {row.epsHint && <span data-field="eps-hint"> velocity or crossing angle differs</span>}
                </td>
                <td data-field="status" title={row.reason ?? undefined}>
                  {row.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ margin: 0, padding: 16, color: 'var(--muted)', fontSize: 13 }}>{PIPE_NOTE}</p>
    </section>
  )
}
