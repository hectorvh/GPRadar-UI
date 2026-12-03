/**
 * Types for the GPRadar-API contract, api_version 2.0 (GPRadar-API app/schemas.py).
 * Everything 2.0 added is optional, so 1.1 responses, and analyses saved from them in
 * IndexedDB, still type-check: a missing field means "absent".
 */

export type Mode = 'full' | 'detector'
export type InputKind = 'image' | 'gprmax'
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
  images: { raw_png?: string | null; processed_png: string }
  axes: Axes
  detections: Detection[]
  warnings: string[]
  /** fit: circle fitting (2.0). */
  timings_ms: { read: number; preprocess: number; inference: number; fit?: number; total: number }
  /** 2.1: true when this is a sample's stored result (its default setup), not a new run. */
  stored?: boolean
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
