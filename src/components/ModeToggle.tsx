import type { InputKind, Mode } from '../lib/types'

const DETECTOR_HINT = 'Only resizes and normalizes for the model. For already processed images. Use Full pipeline for raw files'

interface Props {
  mode: Mode
  onMode: (m: Mode) => void
  kind: InputKind | null
  /** Modes switched on in Settings; with only one on, no choice is shown. */
  modes: Record<Mode, boolean>
}

export function ModeToggle({ mode, onMode, kind, modes }: Props) {
  const full = mode === 'full'
  const choice = modes.full && modes.detector
  return (
    <>
      {choice ? (
        <div className="seg" role="group" aria-label="Processing mode">
          <button type="button" className={full ? 'on' : ''} aria-pressed={full} onClick={() => onMode('full')}>
            Full pipeline
          </button>
          <button type="button" className={full ? '' : 'on'} aria-pressed={!full} onClick={() => onMode('detector')}>
            Detector only
          </button>
        </div>
      ) : (
        <p className="chip" style={{ alignSelf: 'flex-start' }}>
          {full ? 'Full pipeline' : 'Detector only'} · set in Settings
        </p>
      )}
      <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
        {full ? 'Time-zero, dewow, background removal and gain, then detection. For raw data' : DETECTOR_HINT}
      </p>
      {full && kind === 'image' && (
        <p role="alert" className="warn">
          This looks like an image. Preprocessing an already processed image can degrade detection
        </p>
      )}
    </>
  )
}
