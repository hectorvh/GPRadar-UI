import { useEffect } from 'react'
import { shownLabel } from '../lib/detections'
import { DASH, fixed } from '../lib/format'
import { revealElement } from '../lib/scroll'
import type { Detection } from '../lib/types'
import { ConfBar, DetectionsMessage } from './DetectionParts'
import { PIPE_NOTE, pipeRow } from './PipeTable'

interface Props {
  /** Detections at or above the threshold (as for DetectionsTable). */
  shown: Detection[]
  total: number | null
  selectedId: number | null
  /** Set when the selection came from a box: scroll the card into view. */
  scrollToId: number | null
  onSelect: (id: number) => void
  threshold: number
}

/**
 * Detections on phones: one card per detection instead of the table, same data
 * and selection. Exports live in the bottom action bar.
 */
export function DetectionCards({ shown, total, selectedId, scrollToId, onSelect, threshold }: Props) {
  useEffect(() => {
    if (scrollToId != null) revealElement(document.getElementById(`det-card-${scrollToId}`))
  }, [scrollToId])

  return (
    <section aria-label="Detections" className="det-cards-wrap">
      <h2 style={{ margin: 0, padding: '12px 14px', fontSize: 15, fontWeight: 600, borderBottom: '1px solid var(--border)' }}>
        Detections <span style={{ color: 'var(--muted)', fontWeight: 400 }}>· {shownLabel(shown.length, total ?? 0)}</span>
      </h2>
      {shown.length > 0 && (
        <ul className="det-cards">
          {shown.map((d) => {
            const sel = d.id === selectedId
            return (
              <li key={d.id} id={`det-card-${d.id}`} data-id={d.id}>
                <button type="button" className={'det-card' + (sel ? ' sel' : '')} aria-pressed={sel} onClick={() => onSelect(d.id)}>
                  <span className="det-card-top">
                    <span className="mono det-card-id">#{d.id}</span>
                    <ConfBar value={d.confidence} />
                  </span>
                  <span className="det-card-vals">
                    <span>
                      <span className="det-card-label">Apex distance (m)</span>
                      <span className="mono" data-field="distance">
                        {fixed(d.apex.distance_m, 2)}
                      </span>
                    </span>
                    <span>
                      <span className="det-card-label">TWT (ns)</span>
                      <span className="mono" data-field="twt">
                        {fixed(d.apex.twt_ns, 1)}
                      </span>
                    </span>
                    <span>
                      <span className="det-card-label">Depth (m)</span>
                      <span className="mono" data-field="depth">
                        {d.apex.depth_m == null ? DASH : `≈ ${fixed(d.apex.depth_m, 2)}`}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <DetectionsMessage total={total} shown={shown.length} threshold={threshold} />
    </section>
  )
}

interface PipeCardsProps {
  /** Detections at or above the threshold. Rows are the ones that have a circle. */
  shown: Detection[]
  /** axes.depth.velocity_m_ns, used when a circle did not record the velocity. */
  depthVelocity_m_ns: number | null
  selectedId: number | null
  /** Set when the selection came from a circle: scroll the card into view. */
  scrollToId: number | null
  onSelect: (id: number) => void
}

/** Pipe location on phones: one card per circle, the same fields as PipeTable. */
export function PipeCards(p: PipeCardsProps) {
  const rows = p.shown.flatMap((d) => {
    const row = pipeRow(d, p.depthVelocity_m_ns)
    return row ? [row] : []
  })

  useEffect(() => {
    if (p.scrollToId != null) revealElement(document.getElementById(`pipe-card-${p.scrollToId}`))
  }, [p.scrollToId])

  return (
    <section aria-label="Pipe location" className="det-cards-wrap">
      <h2 style={{ margin: 0, padding: '12px 14px', fontSize: 15, fontWeight: 600, borderBottom: '1px solid var(--border)' }}>
        Pipe location <span style={{ color: 'var(--muted)', fontWeight: 400 }}>· {rows.length}</span>
      </h2>
      {rows.length > 0 && (
        <ul className="det-cards">
          {rows.map((row) => {
            const sel = row.id === p.selectedId
            return (
              <li key={row.id} id={`pipe-card-${row.id}`} data-id={row.id}>
                <button type="button" className={'det-card' + (sel ? ' sel' : '')} aria-pressed={sel} onClick={() => p.onSelect(row.id)}>
                  <span className="det-card-top">
                    <span className="mono det-card-id">#{row.id}</span>
                    <ConfBar value={row.confidence} />
                  </span>
                  <span className="det-card-vals" style={{ gridTemplateColumns: '1fr 1fr' }}>
                    <PipeField label="x (m)" field="x" value={row.x} />
                    <PipeField label="Top depth (m)" field="top" value={row.top} />
                    <PipeField label="Centre depth (m)" field="centre" value={row.centre} />
                    <PipeField label="Radius (m) ± std" field="radius" value={row.radius} />
                    <PipeField label="Fit RMS (ns)" field="rms" value={row.rms} />
                    <span>
                      <span className="det-card-label">Fitted εr</span>
                      <span className="mono" data-field="eps">
                        {row.eps}
                        {row.epsHint && <span data-field="eps-hint"> velocity or crossing angle differs</span>}
                      </span>
                    </span>
                    <span>
                      <span className="det-card-label">Status</span>
                      <span data-field="status" title={row.reason ?? undefined}>
                        {row.status}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <p style={{ margin: 0, padding: 16, color: 'var(--muted)', fontSize: 13 }}>{PIPE_NOTE}</p>
    </section>
  )
}

function PipeField({ label, field, value }: { label: string; field: string; value: string }) {
  return (
    <span>
      <span className="det-card-label">{label}</span>
      <span className="mono" data-field={field}>
        {value}
      </span>
    </span>
  )
}
