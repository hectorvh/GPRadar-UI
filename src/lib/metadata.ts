/**
 * The metadata fields: labels, accepted ranges, parsing, the εr / velocity pair, and the
 * values of a shown run or a selected sample.
 */
import { METADATA_FIELDS, type MetaSource, type MetaValue, type MetadataField, type Sample } from './types'

/**
 * Accepted ranges (limits included) are exactly GPRadar-API's app/axes.py RANGES, the
 * source of truth: the API rejects user metadata outside them (invalid_metadata).
 */
export const META: Record<MetadataField, { label: string; unit?: string; placeholder: string; min: number; max: number }> = {
  frequency_mhz: { label: 'Frequency', unit: 'MHz', placeholder: '400', min: 10, max: 3000 },
  time_window_ns: { label: 'Time window', unit: 'ns', placeholder: 'from file', min: 1, max: 5000 },
  trace_spacing_m: { label: 'Trace spacing', unit: 'm', placeholder: 'from file', min: 0.001, max: 5 },
  velocity_m_ns: { label: 'Velocity', unit: 'm/ns', placeholder: '0.10', min: 0.01, max: 0.3 },
  eps_r: { label: 'Permittivity εr', placeholder: '8.99', min: 1, max: 81 },
  tx_rx_offset_m: { label: 'Tx-Rx offset', unit: 'm', placeholder: '0 (from file if known)', min: 0, max: 2 },
}

/** Form text per field (all six; the form shows the API 2.0 ones only when the backend has them). */
export type MetaStrings = Record<MetadataField, string>

export const EMPTY_META: MetaStrings = {
  frequency_mhz: '',
  time_window_ns: '',
  trace_spacing_m: '',
  velocity_m_ns: '',
  eps_r: '',
  tx_rx_offset_m: '',
}

/** Parsed values to send, keyed by field. */
export type MetaValues = Partial<Record<MetadataField, number>>

// ---- εr and velocity: one value seen two ways ----

/** Speed of light in vacuum (m/ns), as in the API: v = C_M_NS / sqrt(εr). */
export const C_M_NS = 0.299792458

/** The half of the pair the form edits and sends; the other is shown read-only, derived. */
export type PairField = 'eps_r' | 'velocity_m_ns'

export const velocityFromEpsR = (eps_r: number) => C_M_NS / Math.sqrt(eps_r)
export const epsRFromVelocity = (velocity_m_ns: number) => (C_M_NS / velocity_m_ns) ** 2

/**
 * Which fields the form edits and sends. `extended`: the backend is API 2.0 (eps_r and the
 * antenna offset exist; a 1.1 backend rejects unknown fields). Of εr and velocity only
 * `pair` is sent, never both: the API rejects a pair that disagrees.
 */
export interface MetaOptions {
  pair: PairField
  extended: boolean
}

/** API 1.1: the four original fields, velocity editable. */
export const BASIC: MetaOptions = { pair: 'velocity_m_ns', extended: false }

/** The fields sent (and validated) with these options. */
export function sentFields(o: MetaOptions): MetadataField[] {
  return o.extended
    ? ['frequency_mhz', 'time_window_ns', 'trace_spacing_m', o.pair, 'tx_rx_offset_m']
    : ['frequency_mhz', 'time_window_ns', 'trace_spacing_m', 'velocity_m_ns']
}

const number = (text: string) => Number(text.trim().replace(',', '.'))

/**
 * The read-only half of the pair, derived from the selected half (3 decimals). Before the
 * selected half has a valid value, the other half's own value (from the run or the sample).
 */
export function derivedPair(strings: MetaStrings, pair: PairField): string {
  const other: PairField = pair === 'eps_r' ? 'velocity_m_ns' : 'eps_r'
  const n = number(strings[pair])
  if (strings[pair].trim() !== '' && Number.isFinite(n) && n >= META[pair].min && n <= META[pair].max) {
    return (pair === 'eps_r' ? velocityFromEpsR(n) : epsRFromVelocity(n)).toFixed(3)
  }
  const own = number(strings[other])
  return strings[other].trim() !== '' && Number.isFinite(own) ? own.toFixed(3) : ''
}

/** Blank fields are omitted; a comma is accepted as decimal separator. Only the fields sent with `o` are read. */
export function parseMetadata(strings: MetaStrings, o: MetaOptions = BASIC): { values: MetaValues; errors: Partial<Record<MetadataField, string>> } {
  const values: MetaValues = {}
  const errors: Partial<Record<MetadataField, string>> = {}
  for (const field of sentFields(o)) {
    const raw = strings[field].trim()
    if (raw === '') continue
    const n = number(raw)
    const { min, max } = META[field]
    if (!Number.isFinite(n)) errors[field] = 'Enter a number.'
    else if (n < min || n > max) errors[field] = `Between ${min} and ${max}.`
    else values[field] = n
  }
  return { values, errors }
}

// ---- the values of a shown run, or of a selected sample before it runs ----

/** A resolved value as form text (at most 6 significant digits); blank when there is none. */
export function metaString(value: number | null): string {
  return value == null || !Number.isFinite(value) ? '' : String(Number(value.toPrecision(6)))
}

/** The metadata a shown result (or a selected sample) has, per field: to prefill the form, compare edits and reset. */
export interface ShownMeta {
  strings: MetaStrings
  /** eps_r and tx_rx_offset_m are absent with API 1.1. */
  resolved: Partial<Record<MetadataField, MetaValue>>
}

export function shownMeta(resolved: Partial<Record<MetadataField, MetaValue>>): ShownMeta {
  const strings = { ...EMPTY_META }
  for (const f of METADATA_FIELDS) strings[f] = metaString(resolved[f]?.value ?? null)
  return { strings, resolved }
}

/**
 * A bundled sample's values from /samples (API 2.0), with source "sample", or null when the
 * sample has none. Edits compare against them as against a result's (see userMeta).
 */
export function sampleMeta(sample: Sample): ShownMeta | null {
  const md = sample.metadata
  if (!md) return null
  const resolved: Partial<Record<MetadataField, MetaValue>> = {}
  for (const f of METADATA_FIELDS) {
    const value = md[f]
    if (value != null) resolved[f] = { value, source: 'sample' }
  }
  return shownMeta(resolved)
}

const edited = (strings: MetaStrings, shown: ShownMeta, f: MetadataField) => strings[f].trim() !== shown.strings[f]

/** True when any field differs from the shown result's value. */
export function metaChanged(strings: MetaStrings, shown: ShownMeta | null): boolean {
  return !!shown && METADATA_FIELDS.some((f) => edited(strings, shown, f))
}

/**
 * The fields to send with a run: what the user typed. With a result (or a sample) shown, that
 * is the fields they edited plus those the run already took from them (source "user"); values
 * that came from the file, the sample or a default are blanked, so the API resolves them again
 * instead of receiving them as the user's. parseMetadata then keeps one half of the pair.
 */
export function userMeta(strings: MetaStrings, shown: ShownMeta | null): MetaStrings {
  if (!shown) return strings
  const out = { ...EMPTY_META }
  for (const f of METADATA_FIELDS) if (edited(strings, shown, f) || shown.resolved[f]?.source === 'user') out[f] = strings[f]
  return out
}

/** Badge of a field: the shown source while unchanged, "user" once edited; none when blank or with nothing shown. */
export function metaSource(f: MetadataField, strings: MetaStrings, shown: ShownMeta | null): MetaSource | null {
  if (!shown || strings[f].trim() === '') return null
  return edited(strings, shown, f) ? 'user' : (shown.resolved[f]?.source ?? null)
}
