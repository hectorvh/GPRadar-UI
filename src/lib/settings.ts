import type { Mode, Sample } from './types'

/** User preferences from the Settings dialog, kept in localStorage. */
export interface Settings {
  /** Show the bundled samples (side menu and first screen). */
  showSamples: boolean
  /** Which processing modes are offered. At least one is always on. */
  modes: Record<Mode, boolean>
  /**
   * Catalog sample ids (API 2.1, featured: false) added from the Samples + dialog.
   * This browser only, in the order they were added.
   */
  addedSamples: string[]
}

export const DEFAULT_SETTINGS: Settings = { showSamples: true, modes: { full: true, detector: true }, addedSamples: [] }

export const SETTINGS_KEY = 'gpradar-settings'

/** Ids remembered from this browser; drop anything that is not a non-empty string, and duplicates. */
function addedIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const ids: string[] = []
  for (const id of raw) {
    if (typeof id === 'string' && id !== '' && !ids.includes(id)) ids.push(id)
  }
  return ids
}

/** Fill missing or invalid fields from the defaults; never leave both modes off. */
export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>
  const m = (r.modes && typeof r.modes === 'object' ? r.modes : {}) as Partial<Record<Mode, unknown>>
  const modes = {
    full: typeof m.full === 'boolean' ? m.full : DEFAULT_SETTINGS.modes.full,
    detector: typeof m.detector === 'boolean' ? m.detector : DEFAULT_SETTINGS.modes.detector,
  }
  if (!modes.full && !modes.detector) modes.full = modes.detector = true
  return {
    showSamples: typeof r.showSamples === 'boolean' ? r.showSamples : DEFAULT_SETTINGS.showSamples,
    modes,
    addedSamples: addedIds(r.addedSamples),
  }
}

/** A catalog sample (API 2.1). Absent or true means featured: shown without being added. */
export function isCatalogSample(s: Sample): boolean {
  return s.featured === false
}

/**
 * What the side menu and Home list: featured samples (a 1.1 or 2.0 list, which has no
 * featured: false, stays as it is), then the catalog samples this browser has added.
 */
export function listedSamples(all: Sample[], addedIds: readonly string[]): Sample[] {
  const featured = all.filter((s) => !isCatalogSample(s))
  const catalog = new Map(all.filter(isCatalogSample).map((s) => [s.id, s]))
  const added: Sample[] = []
  for (const id of addedIds) {
    const s = catalog.get(id)
    if (s) added.push(s)
  }
  return [...featured, ...added]
}

/** Remember a catalog sample. Adding one that is already there changes nothing. */
export function withAddedSample(s: Settings, id: string): Settings {
  if (s.addedSamples.includes(id)) return s
  return { ...s, addedSamples: [...s.addedSamples, id] }
}

/** Forget a catalog sample. Featured samples are not in this list, so they stay. */
export function withoutAddedSample(s: Settings, id: string): Settings {
  if (!s.addedSamples.includes(id)) return s
  return { ...s, addedSamples: s.addedSamples.filter((x) => x !== id) }
}

/**
 * Home sample cards remove an added sample through this. App registers it: the cards
 * are rendered by EmptyState, which does not take a remove callback.
 */
let onRemoveAdded: ((id: string) => void) | null = null

export function bindRemoveAddedSample(fn: ((id: string) => void) | null) {
  onRemoveAdded = fn
}

export function requestRemoveAddedSample(id: string) {
  onRemoveAdded?.(id)
}

/** The mode to use: the preferred one if it is on, otherwise the one that is on. */
export function allowedMode(preferred: Mode, s: Settings): Mode {
  if (s.modes[preferred]) return preferred
  return preferred === 'full' ? 'detector' : 'full'
}

/** Turn a mode on or off; turning off the last mode that is on is ignored. */
export function toggleMode(s: Settings, mode: Mode): Settings {
  const next = { ...s.modes, [mode]: !s.modes[mode] }
  if (!next.full && !next.detector) return s
  return { ...s, modes: next }
}
