/**
 * Types for the GPRadar-API contract, api_version 2.0 (GPRadar-API app/schemas.py).
 * Everything 2.0 added is optional, so 1.1 responses, and analyses saved from them in
 * IndexedDB, still type-check: a missing field means "absent".
 */

export type Mode = 'full' | 'detector'

/** Which result views the setup offers. Both on unless the user unticks them. */
export interface OutputChoice {
  /** Depth axis and the migrated image. */
  depth: boolean
  /** Circle fit per detection: position, top depth and radius. */
  pipes: boolean
}
/** field (API 2.1): a raw record from a real survey, e.g. a catalog sample. */
export type InputKind = 'image' | 'gprmax' | 'field'
/** Where a metadata value came from. "sample" (2.0): the bundled sample's manifest (may be assumed). */
export type MetaSource = 'file' | 'user' | 'sample' | 'default'

export interface ModelInfo {
  repo: string
  file: string
  revision: string
  sha256: string
}

export interface Health {
  status: 'ok'
  api_version: string
  model: ModelInfo
}

/** What is known about a bundled sample (2.0); /run uses these as the file's values. */
export interface SampleMetadata {
  frequency_mhz?: number | null
  time_window_ns?: number | null
  trace_spacing_m?: number | null
  velocity_m_ns?: number | null
  eps_r?: number | null
  tx_rx_offset_m?: number | null
  note: string
}

export interface Sample {
  id: string
  name: string
  kind: InputKind
  default_mode: Mode
  citation: string
  description: string
  /** 2.0; absent or null on 1.1. */
  metadata?: SampleMetadata | null
  /** 2.1: GET /samples/{id}/result returns the stored result of the default setup at once. */
  has_stored_result?: boolean
  /** 2.1: shown first among the samples. */
  featured?: boolean
  /** 2.1: licence of the sample data, e.g. "CC BY 4.0". */
  licence?: string
  /** 2.1: where the sample comes from (dataset, simulation). */
  source?: string
}

/** The metadata fields the form shows and sends (1.1 and 2.0). */
export const META_FIELDS = ['frequency_mhz', 'time_window_ns', 'trace_spacing_m', 'velocity_m_ns'] as const
export type MetaField = (typeof META_FIELDS)[number]

/** Every metadata field of a 2.0 response: the form fields plus eps_r and tx_rx_offset_m (not sent yet). */
export const METADATA_FIELDS = [...META_FIELDS, 'eps_r', 'tx_rx_offset_m'] as const
export type MetadataField = (typeof METADATA_FIELDS)[number]

/** What the client sends in the `metadata` form field (only the form fields: a 1.1 API rejects unknown ones). */
export type MetadataInput = Partial<Record<MetaField, number>>

export interface MetaValue {
  value: number | null
  source: MetaSource
}

export interface Box {
  x_min: number
  y_min: number
  x_max: number
  y_max: number
}

export interface Apex {
  trace: number
  sample: number
  distance_m?: number | null
  twt_ns?: number | null
  depth_m?: number | null
}

export type CircleStatus = 'ok' | 'poor_fit' | 'radius_unresolved' | 'too_few_picks'

/** Buried circle fitted to the hyperbola (2.0); a value is null where the fit gave none. */
export interface Circle {
  x_m: number | null
  top_depth_m: number | null
  centre_depth_m: number | null
  radius_m: number | null
  x_std_m: number | null
  centre_depth_std_m: number | null
  radius_std_m: number | null
  rms_ns: number | null
  n_picks: number
  velocity_m_ns: number | null
  fitted_velocity_m_ns: number | null
  status: CircleStatus
  /** Which rule set the status, in a few words; null when "ok". */
  reason?: string | null
  /** Where the box's energy focused after migration (2.0). Null when migration did not run. */
  migrated_focus?: MigratedFocus | null
}

/** Focus of one detection after migration, in metres. */
export interface MigratedFocus {
  x_m: number
  depth_m: number
}

export interface Detection {
  id: number
  confidence: number
  box_px: Box
  box_norm: Box
  apex: Apex
  /** 2.0; absent on 1.1, null when no circle was fitted. */
  circle?: Circle | null
}

export interface AxisX { unit: 'm' | 'trace'; min: number; max: number }
export interface AxisY { unit: 'ns' | 'sample'; min: number; max: number }
export interface AxisDepth { unit: 'm'; min: number; max: number; velocity_m_ns: number }

export interface Axes {
  x: AxisX
  y: AxisY
  depth: AxisDepth | null
}

/** The preprocessing steps, in the order the server always runs them. */
export const STEP_NAMES = ['time_zero', 'dewow', 'background', 'bandpass', 'gain'] as const
export type StepName = (typeof STEP_NAMES)[number]
export type GainMethod = 'agc' | 'sec'

/** One step the server did not run, and why (API 2.0). */
export interface ProcessingSkip {
  name: StepName
  reason: string
}

/**
 * Settings of the steps that ran. A number is null when that step did not run,
 * or when it is the other gain method (API 2.0).
 */
export interface ProcessingParameters {
  dewow_ns: number | null
  band_low_hz: number | null
  band_high_hz: number | null
  gain_method: GainMethod | null
  agc_ns: number | null
  sec_attenuation_db_m: number | null
  sec_max_gain_db: number | null
  sec_power: number | null
}

/** What the last run did with the five steps (API 2.0). Absent on a 1.1 response. */
export interface Processing {
  steps_available: StepName[]
  steps_run: StepName[]
  steps_skipped: ProcessingSkip[]
  parameters: ProcessingParameters
}

/**
 * The steps the next run should use. SEC numbers are the text in the fields, so a
 * half-typed value is kept. Absent on an old analysis: every step, the API's default
 * gain for the input (api.defaultGain) and the API's SEC numbers.
 */
export interface StepChoice {
  enabled: StepName[]
  gain: GainMethod
  sec_attenuation_db_m: string
  sec_max_gain_db: string
  sec_power: string
}

/**
 * Every step ticked, AGC, and the API's SEC defaults (2 dB/m, 60 dB, power 1). The gain
 * shown and sent is the API's default for the input (api.defaultGain) until the user picks one.
 */
export const DEFAULT_STEP_CHOICE: StepChoice = {
  enabled: [...STEP_NAMES],
  gain: 'agc',
  sec_attenuation_db_m: '2',
  sec_max_gain_db: '60',
  sec_power: '1',
}

/** A choice safe to edit: unknown step names dropped, missing SEC text filled in. */
export function copyStepChoice(c?: StepChoice | null): StepChoice {
  const src = c ?? DEFAULT_STEP_CHOICE
  const enabled = Array.isArray(src.enabled) ? src.enabled : DEFAULT_STEP_CHOICE.enabled
  return {
    enabled: STEP_NAMES.filter((s) => enabled.includes(s)),
    gain: src.gain === 'sec' ? 'sec' : 'agc',
    sec_attenuation_db_m: src.sec_attenuation_db_m ?? DEFAULT_STEP_CHOICE.sec_attenuation_db_m,
    sec_max_gain_db: src.sec_max_gain_db ?? DEFAULT_STEP_CHOICE.sec_max_gain_db,
    sec_power: src.sec_power ?? DEFAULT_STEP_CHOICE.sec_power,
  }
}

export interface RunResponse {
  run_id: string
  api_version: string
  mode: Mode
  model: { repo: string; revision: string }
  input: {
    kind: InputKind
    filename: string
    width_px: number
    height_px: number
    n_traces: number
    n_samples: number
  }
  /** The four form fields always; eps_r and tx_rx_offset_m from 2.0 on. */
  metadata: Record<MetaField, MetaValue> & Partial<Record<Exclude<MetadataField, MetaField>, MetaValue>>
  /** migrated_png is null when migration did not run (2.0). */
  images: { raw_png?: string | null; processed_png: string; migrated_png?: string | null }
  axes: Axes
  detections: Detection[]
  warnings: string[]
  /** fit: circle fitting. migrate: migration (both 2.0). */
  timings_ms: { read: number; preprocess: number; inference: number; fit?: number; migrate?: number; total: number }
  /** 2.1: true when this is a sample's stored result (its default setup), not a new run. */
  stored?: boolean
  /** 2.0: which steps ran. Absent on 1.1. */
  processing?: Processing | null
}

export type ErrorCode =
  | 'bad_request'
  | 'not_found'
  | 'method_not_allowed'
  | 'too_large'
  | 'unsupported_type'
  | 'invalid_metadata'
  | 'rate_limited'
  | 'internal_error'
  | 'busy'
  | 'timeout'
  // client-side only
  | 'network'
  | 'aborted'
  | 'client_timeout'

export interface ErrorBody {
  error: { code: ErrorCode; message: string }
}
