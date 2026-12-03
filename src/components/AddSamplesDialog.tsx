import { useEffect } from 'react'
import { sampleKindLabel } from '../lib/source'
import type { Sample } from '../lib/types'
import { Dialog } from './Dialog'

interface Props {
  open: boolean
  onClose: () => void
  /** Catalog samples (featured: false) not yet added in this browser. */
  samples: Sample[]
  onAdd: (s: Sample) => void
}

/** One line of small grey text: citation and licence, either of which may be absent. */
function credit(s: Sample): string {
  return [s.citation, s.licence].map((x) => x?.trim()).filter((x): x is string => !!x).join(' · ')
}

/**
 * Catalog samples from GET /samples that are not in the Samples section yet.
 * Focus trap and backdrop come from Dialog (showModal); Escape closes it here too,
 * so it still closes where the browser does not (jsdom).
 */
export function AddSamplesDialog({ open, onClose, samples, onAdd }: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <Dialog open={open} onClose={onClose} title="Add samples" width={480}>
      {samples.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>All available samples are already in your list.</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '60vh', overflow: 'auto' }}>
          {samples.map((s) => {
            const line = credit(s)
            return (
              <li key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1 }}>
                  <span style={{ fontWeight: 600 }}>{s.name}</span>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>{sampleKindLabel(s.kind)}</span>
                  {s.description.trim() !== '' && (
                    <span style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.description}>
                      {s.description}
                    </span>
                  )}
                  {line !== '' && <span style={{ fontSize: 11, color: 'var(--muted)' }}>{line}</span>}
                </span>
                <button type="button" className="btn sm" style={{ flex: '0 0 auto' }} aria-label={`Add ${s.name}`} onClick={() => onAdd(s)}>
                  Add
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Dialog>
  )
}
