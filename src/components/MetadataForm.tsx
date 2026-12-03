import { META, derivedPair, metaSource, type MetaStrings, type PairField, type ShownMeta } from '../lib/metadata'
import type { MetadataField, MetaSource } from '../lib/types'
import { ChevronIcon, ResetSlot } from './icons'

/** Badge text per source. */
const SOURCE_LABEL: Record<MetaSource, string> = { file: 'file', user: 'you', sample: 'sample', default: 'default' }
const SOURCE_TITLE: Record<MetaSource, string> = {
  file: 'Read from the file header in this run',
  user: 'Your value',
  sample: "From the bundled sample's information in this run (may be assumed)",
  default: 'Default value used in this run',
}

const PAIR_LABEL: Record<PairField, string> = { eps_r: 'Permittivity εr', velocity_m_ns: 'Velocity' }
const EPS_R_HELP = 'Typical: dry sand 3-5, moist soil 10-20, wet clay 15-40. Depth and circles scale with it.'

interface Props {
  open: boolean
  onToggle: () => void
  values: MetaStrings
  onChange: (field: MetadataField, value: string) => void
  errors: Partial<Record<MetadataField, string>>
  /** The shown result's (or selected sample's) metadata: each field gets a badge with its source. */
  shown: ShownMeta | null
  /** API 2.0 backend: εr / velocity switch and the antenna offset. False: the four 1.1 fields. */
  extended?: boolean
  /** Which of εr and velocity is edited and sent (the other is derived). */
  pair?: PairField
  onPair?: (p: PairField) => void
  /** The selected sample's note from its manifest. */
  note?: string | null
  /**
   * The shown run's metadata, for a reset icon on each field that differs.
   * Null when no result is on screen (a new setup, or a sample not yet run).
   */
  run?: { strings: MetaStrings; pair: PairField } | null
}

export function MetadataForm({ open, onToggle, values, onChange, errors, shown, extended = false, pair = 'eps_r', onPair, note, run = null }: Props) {
  const badge = (f: MetadataField) => {
    const source = metaSource(f, values, shown)
    return (
      source && (
        <span className="chip" style={{ fontSize: 11, padding: '0 6px', lineHeight: '16px' }} title={SOURCE_TITLE[source]} data-source={source}>
          {SOURCE_LABEL[source]}
        </span>
      )
    )
  }

  const differs = (f: MetadataField) => !!run && values[f].trim() !== run.strings[f].trim()
  const shownText = (f: MetadataField) => run?.strings[f].trim() || 'blank'
  // εr and velocity are one setting: the "Ground velocity from" choice and both values.
  const pairChanged = !!run && (pair !== run.pair || differs('eps_r') || differs('velocity_m_ns'))
  const pairText = () => {
    if (!run) return ''
    const n = run.strings[run.pair].trim()
    return n ? `${PAIR_LABEL[run.pair]}, ${n}` : PAIR_LABEL[run.pair]
  }
  const resetPair = () => {
    if (!run) return
    onPair?.(run.pair)
    onChange('eps_r', run.strings.eps_r)
    onChange('velocity_m_ns', run.strings.velocity_m_ns)
  }

  const field = (f: MetadataField, help?: string, paired = false) => {
    const unit = META[f].unit
    return (
    <div className="field" key={f}>
      <label htmlFor={`m-${f}`}>
        {META[f].label} {badge(f)}
      </label>
      <div className="field-input">
        <span className={'unit-box' + (unit ? ' has-unit' : '')}>
          <input
            id={`m-${f}`}
            inputMode="decimal"
            autoComplete="off"
            placeholder={META[f].placeholder}
            value={values[f]}
            aria-label={unit ? `${META[f].label} in ${unit}` : undefined}
            aria-invalid={errors[f] ? true : undefined}
            aria-describedby={[errors[f] && `m-${f}-err`, help && `m-${f}-help`].filter(Boolean).join(' ') || undefined}
            onChange={(e) => onChange(f, e.target.value)}
          />
          {unit && (
            <span className="unit" aria-hidden="true">
              {unit}
            </span>
          )}
        </span>
        {run && !paired && <ResetSlot name={META[f].label} value={shownText(f)} changed={differs(f)} onReset={() => onChange(f, run.strings[f])} />}
        {run && paired && <ResetSlot name="Ground velocity from" value={pairText()} changed={pairChanged} onReset={resetPair} />}
      </div>
      {errors[f] && (
        <span className="field-error" id={`m-${f}-err`}>
          {errors[f]}
        </span>
      )}
    </div>
    )
  }

  const other: PairField = pair === 'eps_r' ? 'velocity_m_ns' : 'eps_r'
  const derived = derivedPair(values, pair)
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 } as const
  const muted = { margin: 0, fontSize: 12, color: 'var(--muted)' } as const

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <button type="button" className="sec-toggle" aria-expanded={open} aria-controls="meta-fields" onClick={onToggle}>
        <span className="sec-title">
          3 · Metadata <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>(optional)</span>
        </span>
        <span className="sec-chevron">
          <ChevronIcon open={open} />
        </span>
      </button>
      {open && (
        <div id="meta-fields" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {extended ? (
            <>
              <div style={grid}>
                {field('frequency_mhz')}
                {field('time_window_ns')}
                {field('trace_spacing_m')}
                {field('tx_rx_offset_m')}
              </div>

              {/* εr and velocity are one value: edit one, the other is derived (only one is sent). */}
              <div className="seg" role="group" aria-label="Ground velocity from">
                {(['eps_r', 'velocity_m_ns'] as const).map((p) => (
                  <button key={p} type="button" className={pair === p ? 'on' : ''} aria-pressed={pair === p} onClick={() => onPair?.(p)}>
                    {PAIR_LABEL[p]}
                  </button>
                ))}
              </div>
              <div style={grid}>
                {field(pair, pair === 'eps_r' ? EPS_R_HELP : undefined, true)}
                <div className="field">
                  <label htmlFor={`m-${other}`}>
                    {META[other].label} <span className="src">derived</span>
                  </label>
                  <span className={'unit-box' + (META[other].unit ? ' has-unit' : '')}>
                    <output id={`m-${other}`} className="mono derived-value" aria-live="polite" style={{ minHeight: 36, display: 'flex', alignItems: 'center', padding: '0 10px', color: 'var(--muted)' }}>
                      {derived || '—'}
                    </output>
                    {META[other].unit && (
                      <span className="unit" aria-hidden="true">
                        {META[other].unit}
                      </span>
                    )}
                  </span>
                </div>
              </div>
              {pair === 'eps_r' && (
                <p id="m-eps_r-help" style={muted}>
                  {EPS_R_HELP}
                </p>
              )}
            </>
          ) : (
            <div style={grid}>
              {field('frequency_mhz')}
              {field('time_window_ns')}
              {field('trace_spacing_m')}
              {field('velocity_m_ns')}
            </div>
          )}

          {note && (
            <p className="sample-note" style={{ ...muted, fontSize: 11 }}>
              {note}
            </p>
          )}
          <p style={muted}>
            {extended
              ? 'Leave blank to use the values from the file header, the sample or defaults. A value you enter replaces the file’s'
              : 'Leave blank to use values from the file header or defaults. A value in the file header takes precedence over yours'}
          </p>
        </div>
      )}
    </div>
  )
}
