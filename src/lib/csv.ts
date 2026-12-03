/** Detections → CSV, made in the browser (no export endpoint). */
import { filterByThreshold } from './detections'
import { isoDate, safeStem } from './format'
import { epsRFromVelocity } from './metadata'
import type { Detection, Mode, RunResponse } from './types'

/** The circle columns, shared with pipes.csv in a project zip. */
export const CIRCLE_COLUMNS = [
  'circle_x_m',
  'circle_top_depth_m',
  'circle_centre_depth_m',
  'circle_radius_m',
  'circle_radius_std_m',
  'circle_rms_ns',
  'circle_fitted_eps_r',
  'circle_status',
  'circle_reason',
  'migrated_focus_x_m',
  'migrated_focus_depth_m',
] as const

export const CSV_COLUMNS = [
  'id',
  'confidence',
  'x_min',
  'y_min',
  'x_max',
  'y_max',
  'apex_trace',
  'apex_sample',
  'apex_distance_m',
  'apex_twt_ns',
  'apex_depth_m',
  // per analysis (the same on every row); empty on a 1.1 result
  'eps_r',
  'tx_rx_offset_m',
  'steps_run',
  'gain_method',
  'sec_attenuation_db_m',
  'sec_max_gain_db',
  'sec_power',
  'migrated',
  // per detection: the fitted circle (2.0); empty when there is none
  ...CIRCLE_COLUMNS,
] as const

export interface CsvContext {
  mode: Mode
  revision: string
  threshold: number
  velocity: number | null
  date: Date
  /** What the run did (2.0): εr, offset, steps, gain, migration. Absent: those cells stay empty. */
  analysis?: AnalysisFields
}

/** Per-analysis cells, in CSV_COLUMNS order after apex_depth_m. */
export interface AnalysisFields {
  eps_r: number | null
  tx_rx_offset_m: number | null
  /** Semicolon-separated, in run order; empty when the response has no processing block. */
  steps_run: string
  gain_method: string
  sec_attenuation_db_m: number | null
  sec_max_gain_db: number | null
  sec_power: number | null
  /** yes / no, or empty when the response cannot say (1.1). */
  migrated: string
}

/** The per-analysis cells of one result. A 1.1 result has none of these, so all are empty. */
export function analysisFields(r: RunResponse): AnalysisFields {
  const params = r.processing?.parameters ?? null
  const sec = params?.gain_method === 'sec'
  const migratedPng = r.images.migrated_png
  return {
    eps_r: r.metadata.eps_r?.value ?? null,
    tx_rx_offset_m: r.metadata.tx_rx_offset_m?.value ?? null,
    steps_run: r.processing ? r.processing.steps_run.join(';') : '',
    gain_method: params?.gain_method ?? '',
    sec_attenuation_db_m: sec ? params.sec_attenuation_db_m : null,
    sec_max_gain_db: sec ? params.sec_max_gain_db : null,
    sec_power: sec ? params.sec_power : null,
    migrated: migratedPng === undefined ? '' : migratedPng ? 'yes' : 'no',
  }
}

/** Everything detectionsToCsv needs for one result, at a threshold. */
export function csvContext(r: RunResponse, threshold: number, date: Date): CsvContext {
  return {
    mode: r.mode,
    revision: r.model.revision,
    threshold,
    velocity: r.metadata.velocity_m_ns.value,
    date,
    analysis: analysisFields(r),
  }
}

/** The circle cells of one detection, in CIRCLE_COLUMNS order; all empty without a circle. */
export function circleCells(d: Detection): (string | number | null | undefined)[] {
  const c = d.circle
  if (!c) return CIRCLE_COLUMNS.map(() => null)
  return [
    c.x_m,
    c.top_depth_m,
    c.centre_depth_m,
    c.radius_m,
    c.radius_std_m,
    c.rms_ns,
    fittedEpsR(c.fitted_velocity_m_ns),
    c.status,
    c.reason,
    c.migrated_focus?.x_m,
    c.migrated_focus?.depth_m,
  ]
}

/** εr of the fitted velocity, rounded to two decimals; null without one. */
function fittedEpsR(v: number | null | undefined): number | null {
  if (v == null || !(v > 0)) return null
  return Math.round(epsRFromVelocity(v) * 100) / 100
}

/** Quote a field when needed; neutralise leading formula characters in text. */
export function csvField(value: string | number | null | undefined): string {
  if (value == null) return ''
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  let text = value
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Comment lines are not quoted CSV, so keep them on one line. */
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ')

export function detectionsToCsv(detections: Detection[], ctx: CsvContext, circles = true): string {
  const shown = filterByThreshold(detections, ctx.threshold)
  // Pipe estimation off: the circle columns are left out. The rest of the row stays.
  const columns = circles ? CSV_COLUMNS : CSV_COLUMNS.filter((c) => !(CIRCLE_COLUMNS as readonly string[]).includes(c))
  const lines = [
    `# GPRadar detections`,
    `# mode: ${oneLine(ctx.mode)}`,
    `# model_revision: ${oneLine(ctx.revision)}`,
    `# confidence_threshold: ${ctx.threshold.toFixed(2)}`,
    `# velocity_m_ns: ${ctx.velocity ?? ''}`,
    `# date: ${ctx.date.toISOString()}`,
    `# box coordinates in processed-image pixels; depth assumes a constant velocity and is approximate`,
    columns.join(','),
  ]
  const a = ctx.analysis
  const perAnalysis = a
    ? [a.eps_r, a.tx_rx_offset_m, a.steps_run, a.gain_method, a.sec_attenuation_db_m, a.sec_max_gain_db, a.sec_power, a.migrated]
    : [null, null, null, null, null, null, null, null]
  for (const d of shown) {
    const row = [
      d.id,
      d.confidence,
      d.box_px.x_min,
      d.box_px.y_min,
      d.box_px.x_max,
      d.box_px.y_max,
      d.apex.trace,
      d.apex.sample,
      d.apex.distance_m,
      d.apex.twt_ns,
      d.apex.depth_m,
      ...perAnalysis,
      ...(circles ? circleCells(d) : []),
    ]
    lines.push(row.map(csvField).join(','))
  }
  return lines.join('\r\n') + '\r\n'
}

/** gpradar_<input>_<date>.<ext> */
export function exportFilename(input: string, date: Date, ext: 'csv' | 'png' | 'zip'): string {
  return `gpradar_${safeStem(input)}_${isoDate(date)}.${ext}`
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
