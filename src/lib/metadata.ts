/** The four optional metadata fields: labels, accepted ranges, parsing, and the values of a shown run. */
import { META_FIELDS, type MetaField, type MetaSource, type MetaValue, type MetadataInput } from './types'

/**
 * Accepted ranges (limits included) are exactly GPRadar-API's app/axes.py RANGES, the
 * source of truth: the API rejects user metadata outside them (invalid_metadata).
 */
export const META: Record<MetaField, { label: string; placeholder: string; min: number; max: number }> = {
  frequency_mhz: { label: 'Frequency (MHz)', placeholder: '400', min: 10, max: 3000 },
  time_window_ns: { label: 'Time window (ns)', placeholder: 'from file', min: 1, max: 5000 },
  trace_spacing_m: { label: 'Trace spacing (m)', placeholder: 'from file', min: 0.001, max: 5 },
  velocity_m_ns: { label: 'Velocity (m/ns)', placeholder: '0.10', min: 0.01, max: 0.3 },
}

export type MetaStrings = Record<MetaField, string>

export const EMPTY_META: MetaStrings = { frequency_mhz: '', time_window_ns: '', trace_spacing_m: '', velocity_m_ns: '' }

/** Blank fields are omitted; a comma is accepted as decimal separator. */
export function parseMetadata(strings: MetaStrings): { values: MetadataInput; errors: Partial<Record<MetaField, string>> } {
  const values: MetadataInput = {}
  const errors: Partial<Record<MetaField, string>> = {}
  for (const field of META_FIELDS) {
    const raw = strings[field].trim().replace(',', '.')
    if (raw === '') continue
    const n = Number(raw)
    const { min, max } = META[field]
    if (!Number.isFinite(n)) errors[field] = 'Enter a number.'
    else if (n < min || n > max) errors[field] = `Between ${min} and ${max}.`
    else values[field] = n
  }
  return { values, errors }
}

/** A resolved value as form text (at most 6 significant digits); blank when the run had none. */
export function metaString(value: number | null): string {
  return value == null || !Number.isFinite(value) ? '' : String(Number(value.toPrecision(6)))
}

/** The metadata a shown result used, per field: to prefill the form, compare edits and reset. */
export interface ShownMeta {
  strings: MetaStrings
  resolved: Record<MetaField, MetaValue>
}

export function shownMeta(resolved: Record<MetaField, MetaValue>): ShownMeta {
  const strings = { ...EMPTY_META }
  for (const f of META_FIELDS) strings[f] = metaString(resolved[f]?.value ?? null)
  return { strings, resolved }
}

const edited = (strings: MetaStrings, shown: ShownMeta, f: MetaField) => strings[f].trim() !== shown.strings[f]

/** True when any field differs from the shown result's value. */
export function metaChanged(strings: MetaStrings, shown: ShownMeta | null): boolean {
  return !!shown && META_FIELDS.some((f) => edited(strings, shown, f))
}

/**
 * The fields to send with a run: what the user typed. With a result shown, that is the
 * fields they edited plus those the run already took from them (source "user"); values
 * the run took from the file or a default are blanked, so the API resolves them again
 * instead of receiving them as the user's.
 */
export function userMeta(strings: MetaStrings, shown: ShownMeta | null): MetaStrings {
  if (!shown) return strings
  const out = { ...EMPTY_META }
  for (const f of META_FIELDS) if (edited(strings, shown, f) || shown.resolved[f]?.source === 'user') out[f] = strings[f]
  return out
}

/** Badge of a field: the shown run's source while unchanged, "user" once edited; none when blank or before a run. */
export function metaSource(f: MetaField, strings: MetaStrings, shown: ShownMeta | null): MetaSource | null {
  if (!shown || strings[f].trim() === '') return null
  return edited(strings, shown, f) ? 'user' : (shown.resolved[f]?.source ?? null)
}
