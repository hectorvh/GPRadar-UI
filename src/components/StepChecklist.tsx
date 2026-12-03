import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import { STEP_NAMES, type GainMethod, type InputKind, type Mode, type Processing, type ProcessingParameters, type StepChoice, type StepName } from '../lib/types'
import { ResetSlot } from './icons'

/**
 * The five preprocessing steps, in the order the server always runs them.
 * The Preprocessing tab and the sidebar each render one; both read and write the
 * same choice through StepsContext, so the viewer does not have to own the state.
 */
export interface StepsControl {
  choice: StepChoice
  onChange: (next: StepChoice) => void
  kind: InputKind | null
  mode: Mode
  /** API 2.0 or newer: the server accepts a steps field. */
  supportsSteps: boolean
  /** The last run, when the response included one. */
  processing: Processing | null
  /** The shown run's steps. Null when no result is on screen: no reset icons. */
  baseline?: StepChoice | null
  /** Puts the gain method back, including where it came from (default, user or saved). */
  resetGain?: () => void
}

const StepsContext = createContext<StepsControl | null>(null)

export function StepsProvider({ value, children }: { value: StepsControl; children: ReactNode }) {
  return <StepsContext.Provider value={value}>{children}</StepsContext.Provider>
}

/** The shared checklist. Renders nothing until App has provided the choice. */
export function StepsSlot({ collapsible = false }: { collapsible?: boolean }) {
  const control = useContext(StepsContext)
  if (!control) return null
  return <StepChecklist {...control} collapsible={collapsible} />
}

const HELP: Record<Exclude<StepName, 'bandpass' | 'gain'>, string> = {
  time_zero: 'aligns every trace to the direct wave',
  dewow: 'removes the slow low-frequency drift',
  background: 'subtracts the mean trace (removes flat bands; also weakens flat-lying reflectors)',
}

const LABELS: Record<StepName, string> = {
  time_zero: 'Time zero',
  dewow: 'Dewow',
  background: 'Background removal',
  bandpass: 'Band-pass',
  gain: 'Gain',
}

const NEEDS_API = 'step choice needs API 2.0'
const DETECTOR_HINT = 'switch to Full to choose steps'

function mhz(hz: number): string {
  return String(Math.round((hz / 1e6) * 1000) / 1000)
}

function bandHelp(p: ProcessingParameters | null): string {
  const base = "keeps the antenna's frequency band"
  if (p?.band_low_hz == null || p.band_high_hz == null) return base
  return `${base} (${mhz(p.band_low_hz)}-${mhz(p.band_high_hz)} MHz)`
}

function agcHelp(p: ProcessingParameters | null): string {
  const window = p?.agc_ns != null ? ` (${p.agc_ns} ns)` : ''
  return `evens out amplitudes over a window${window}; true relative amplitudes are lost`
}

const SEC_HELP = 'undoes geometric spreading and soil attenuation with one gain curve for all traces; relative amplitudes are kept'

/** What the server said it did with this step, in the words the checklist uses. */
function skipText(reason: string): string {
  if (reason === 'not requested') return 'switched off'
  if (reason === 'no time zero for images') return 'not for images'
  return reason
}

interface RowProps {
  control: StepsControl
  step: StepName
}

function rowStatus(control: StepsControl, step: StepName): string | null {
  const { supportsSteps, mode, kind, processing } = control
  if (!supportsSteps) return mode === 'full' ? 'ran' : 'detector mode'
  if (step === 'time_zero' && kind === 'image') return 'not for images'
  if (mode === 'detector') return 'detector mode'
  if (!processing) return null
  if (processing.steps_run.includes(step)) return 'ran'
  const reason = processing.steps_skipped.find((s) => s.name === step)?.reason
  return reason ? skipText(reason) : null
}

function rowChecked(control: StepsControl, step: StepName): boolean {
  if (!control.supportsSteps && control.mode === 'full') return true
  if (control.supportsSteps && step === 'time_zero' && control.kind === 'image') return false
  return control.choice.enabled.includes(step)
}

function rowDisabled(control: StepsControl, step: StepName): boolean {
  if (!control.supportsSteps || control.mode === 'detector') return true
  return step === 'time_zero' && control.kind === 'image'
}

const helpStyle = { margin: '2px 0 0', paddingLeft: 28, fontSize: 12, color: 'var(--muted)' } as const

function StepRow({ control, step }: RowProps) {
  const n = STEP_NAMES.indexOf(step) + 1
  const checked = rowChecked(control, step)
  const disabled = rowDisabled(control, step)
  const status = rowStatus(control, step)
  const params = control.processing?.parameters ?? null
  const help = step === 'bandpass' ? bandHelp(params) : step === 'gain' ? '' : HELP[step]

  const toggle = () => {
    if (disabled) return
    const has = control.choice.enabled.includes(step)
    const enabled = STEP_NAMES.filter((s) => (s === step ? !has : control.choice.enabled.includes(s)))
    control.onChange({ ...control.choice, enabled })
  }

  return (
    <li data-step={step} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <input type="checkbox" aria-label={LABELS[step]} checked={checked} disabled={disabled} onChange={toggle} />
          <span style={{ fontWeight: 600 }}>
            {n} {LABELS[step]}
          </span>
          {status && <span className="src">{status}</span>}
        </label>
        {step === 'gain' && <GainToggle control={control} />}
        {step === 'gain' && control.baseline && (
          <ResetSlot
            name="Gain method"
            value={control.baseline.gain === 'sec' ? 'SEC' : 'AGC'}
            changed={control.choice.gain !== control.baseline.gain}
            onReset={() => control.resetGain?.()}
          />
        )}
        {control.baseline && (
          <span style={{ marginLeft: step === 'gain' ? undefined : 'auto' }}>
            <ResetSlot
              name={LABELS[step]}
              value={control.baseline.enabled.includes(step) ? 'on' : 'off'}
              changed={control.choice.enabled.includes(step) !== control.baseline.enabled.includes(step)}
              onReset={() => {
                const was = control.baseline!.enabled.includes(step)
                const enabled = was
                  ? STEP_NAMES.filter((s) => s === step || control.choice.enabled.includes(s))
                  : control.choice.enabled.filter((s) => s !== step)
                control.onChange({ ...control.choice, enabled })
              }}
            />
          </span>
        )}
      </div>
      {help && <p style={helpStyle}>{help}</p>}
      {step === 'gain' && <GainDetail control={control} />}
    </li>
  )
}

function GainToggle({ control }: { control: StepsControl }) {
  const gainOn = rowChecked(control, 'gain') && !rowDisabled(control, 'gain')
  const setGain = (gain: GainMethod) => {
    if (!gainOn) return
    control.onChange({ ...control.choice, gain })
  }
  return (
    <div className="seg" role="group" aria-label="Gain method" style={{ marginLeft: 'auto', opacity: gainOn ? 1 : 0.45 }}>
      {(['sec', 'agc'] as const).map((g) => (
        <button key={g} type="button" disabled={!gainOn} className={control.choice.gain === g ? 'on' : ''} aria-pressed={control.choice.gain === g} onClick={() => setGain(g)}>
          {g === 'agc' ? 'AGC' : 'SEC'}
        </button>
      ))}
    </div>
  )
}

function GainDetail({ control }: { control: StepsControl }) {
  const params = control.processing?.parameters ?? null
  const gainOn = rowChecked(control, 'gain') && !rowDisabled(control, 'gain')
  const sec = control.choice.gain === 'sec'
  const setSec = (key: 'sec_attenuation_db_m' | 'sec_max_gain_db' | 'sec_power', value: string) => {
    control.onChange({ ...control.choice, [key]: value })
  }
  return (
    <>
      <p style={helpStyle}>{sec ? SEC_HELP : agcHelp(params)}</p>
      {sec && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingLeft: 28, opacity: gainOn ? 1 : 0.45 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            <SecField label="Attenuation (dB/m)" aria="SEC attenuation (dB/m)" value={control.choice.sec_attenuation_db_m} restore={control.baseline?.sec_attenuation_db_m} disabled={!gainOn} onChange={(v) => setSec('sec_attenuation_db_m', v)} />
            <SecField label="Max gain (dB)" aria="SEC max gain (dB)" value={control.choice.sec_max_gain_db} restore={control.baseline?.sec_max_gain_db} disabled={!gainOn} onChange={(v) => setSec('sec_max_gain_db', v)} />
            <SecField label="Power" aria="SEC power" value={control.choice.sec_power} restore={control.baseline?.sec_power} disabled={!gainOn} onChange={(v) => setSec('sec_power', v)} />
          </div>
          <p className="src" style={{ margin: 0 }}>
            Attenuation ≈ 1.69 × σ (mS/m) / √εr
          </p>
        </div>
      )}
    </>
  )
}

function SecField({
  label,
  aria,
  value,
  restore,
  disabled,
  onChange,
}: {
  label: string
  aria: string
  value: string
  /** The run's number, or null when no result is shown (no icon). */
  restore: string | null | undefined
  disabled: boolean
  onChange: (v: string) => void
}) {
  return (
    <label className="field" style={{ gap: 2 }}>
      <span>{label}</span>
      <div className="field-input">
        <input aria-label={aria} inputMode="decimal" disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} />
        {restore != null && (
          <ResetSlot name={label} value={restore.trim() || 'blank'} changed={value.trim() !== restore.trim()} onReset={() => onChange(restore)} />
        )}
      </div>
    </label>
  )
}

export function StepChecklist({ collapsible = false, ...control }: StepsControl & { collapsible?: boolean }) {
  const [open, setOpen] = useState(true)
  const regionId = useId()
  const show = !collapsible || open
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      {collapsible && (
        <button type="button" className="linkbtn" aria-expanded={open} aria-controls={regionId} onClick={() => setOpen((o) => !o)} style={{ alignSelf: 'flex-start' }}>
          Processing steps
        </button>
      )}
      {show && (
        <div id={regionId} role="group" aria-label="Processing steps" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {STEP_NAMES.map((step) => (
              <StepRow key={step} control={control} step={step} />
            ))}
          </ol>
          {!control.supportsSteps && <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>{NEEDS_API}</p>}
          {control.supportsSteps && control.mode === 'detector' && <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>{DETECTOR_HINT}</p>}
        </div>
      )}
    </div>
  )
}
