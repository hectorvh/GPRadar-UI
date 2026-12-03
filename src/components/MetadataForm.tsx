import { META, metaSource, type MetaStrings, type ShownMeta } from '../lib/metadata'
import { META_FIELDS, type MetaField, type MetaSource } from '../lib/types'

/** Badge text per source. */
const SOURCE_LABEL: Record<MetaSource, string> = { file: 'file', user: 'you', sample: 'sample', default: 'default' }
const SOURCE_TITLE: Record<MetaSource, string> = {
  file: 'Read from the file header in this run',
  user: 'Your value',
  sample: "From the bundled sample's information in this run (may be assumed)",
  default: 'Default value used in this run',
}

interface Props {
  open: boolean
  onToggle: () => void
  values: MetaStrings
  onChange: (field: MetaField, value: string) => void
  errors: Partial<Record<MetaField, string>>
  /** The shown result's metadata (prefilled values): each field gets a badge with its source. */
  shown: ShownMeta | null
}

export function MetadataForm({ open, onToggle, values, onChange, errors, shown }: Props) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <button
        type="button"
        className="btn ghost"
        style={{ justifyContent: 'space-between', padding: '0 4px' }}
        aria-expanded={open}
        aria-controls="meta-fields"
        onClick={onToggle}
      >
        <span className="sec-title">
          3 · Metadata <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>(optional)</span>
        </span>
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div id="meta-fields" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
            {META_FIELDS.map((f) => {
              const source = metaSource(f, values, shown)
              return (
                <div className="field" key={f}>
                  <label htmlFor={`m-${f}`}>
                    {META[f].label}{' '}
                    {source && (
                      <span
                        className="chip"
                        style={{ fontSize: 11, padding: '0 6px', lineHeight: '16px' }}
                        title={SOURCE_TITLE[source]}
                        data-source={source}
                      >
                        {SOURCE_LABEL[source]}
                      </span>
                    )}
                  </label>
                  <input
                    id={`m-${f}`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={META[f].placeholder}
                    value={values[f]}
                    aria-invalid={errors[f] ? true : undefined}
                    aria-describedby={errors[f] ? `m-${f}-err` : undefined}
                    onChange={(e) => onChange(f, e.target.value)}
                  />
                  {errors[f] && (
                    <span className="field-error" id={`m-${f}-err`}>
                      {errors[f]}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
            Leave blank to use values from the file header or defaults. A value in the file header takes precedence over yours
          </p>
        </div>
      )}
    </div>
  )
}
