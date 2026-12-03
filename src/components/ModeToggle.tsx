import type { InputKind, Mode } from '../lib/types'
import { ResetSlot } from './icons'

const MODE_LABEL: Record<Mode, string> = { full: 'Full pipeline', detector: 'Detector only' }

interface Props {
  mode: Mode
  onMode: (m: Mode) => void
  kind: InputKind | null
  /** Modes switched on in Settings; with only one on, no choice is shown. */
  modes: Record<Mode, boolean>
  /** The shown run's mode. Null when no result is on screen: no reset icon. */
  shownMode?: Mode | null
}

export function ModeToggle({ mode, onMode, kind, modes, shownMode = null }: Props) {
  const full = mode === 'full'
  const choice = modes.full && modes.detector
  return (
    <>
      {choice ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div className="seg" role="group" aria-label="Processing mode" style={{ flex: '1 1 auto' }}>
            <button type="button" className={full ? 'on' : ''} aria-pressed={full} onClick={() => onMode('full')}>
              Full pipeline
            </button>
            <button type="button" className={full ? '' : 'on'} aria-pressed={!full} onClick={() => onMode('detector')}>
              Detector only
            </button>
          </div>
          {shownMode != null && (
            <ResetSlot
              name="Processing mode"
              value={MODE_LABEL[shownMode]}
              changed={mode !== shownMode}
              onReset={() => onMode(shownMode)}
            />
          )}
        </div>
      ) : (
        <p className="chip" style={{ alignSelf: 'flex-start' }}>
          {full ? 'Full pipeline' : 'Detector only'} · set in Settings
        </p>
      )}
      <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
        {full
          ? 'Time-zero, dewow, background removal and gain, then detection. For raw data'
          : 'Only resizes and normalizes for the model. For already processed images'}
      </p>
      {full && kind === 'image' && (
        <p role="alert" className="warn">
          This looks like an image. Preprocessing an already processed image can degrade detection
        </p>
      )}
      {!full && kind === 'gprmax' && (
        <p role="alert" className="warn">
          Raw data without preprocessing: detections will be poor. Use Full pipeline for raw files
        </p>
      )}
    </>
  )
}
