import type { SamplesState } from '../hooks/useBackend'
import { sampleKindLabel } from '../lib/source'
import type { Sample } from '../lib/types'
import { SampleIcon } from './icons'

interface Props {
  samples: SamplesState
  onPickSample: (s: Sample) => void
  /** The detector server is still waking up: samples are not loaded yet. */
  waking: boolean
  /** Section label above the cards. */
  label: string
}

/** The bundled samples as cards (Home, and step 1 of a new analysis). */
export function SampleCards({ samples, onPickSample, waking, label }: Props) {
  return (
    <div className="sample-section">
      <p className="sec-title" style={{ marginBottom: 8 }}>
        {label}
      </p>
      <div className="sample-cards">
        {samples.status === 'ok' &&
          samples.samples.map((s) => (
            <button key={s.id} type="button" className="sample-card" onClick={() => onPickSample(s)} title={s.description}>
              <span className="sample-card-icon">
                <SampleIcon simulated={s.kind !== 'image'} />
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flex: 1, textAlign: 'left' }}>
                <span style={{ fontWeight: 600 }}>{s.name}</span>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{sampleKindLabel(s.kind)}</span>
              </span>
            </button>
          ))}
        {samples.status === 'loading' && [0, 1, 2].map((i) => <span key={i} className="skeleton" style={{ height: 62 }} aria-hidden="true" />)}
        {samples.status === 'loading' && (
          <span className="sr" aria-live="polite">
            {waking ? 'Starting the detector server…' : 'Loading samples…'}
          </span>
        )}
        {samples.status === 'error' && (
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>Samples are unavailable right now. You can still upload a file</p>
        )}
      </div>
    </div>
  )
}
