/** Fetch wrappers for GPRadar-API with AbortController and timeouts. */
import {
  copyStepChoice,
  STEP_NAMES,
  type ErrorBody,
  type ErrorCode,
  type GainMethod,
  type Health,
  type InputKind,
  type MetadataInput,
  type Mode,
  type RunResponse,
  type Sample,
  type StepChoice,
  type StepName,
} from './types'

export const API_URL: string = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly code: ErrorCode

  constructor(status: number, code: ErrorCode, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

/** An AbortSignal that fires on the caller's signal or after `ms`. */
function withTimeout(ms: number, outer?: AbortSignal) {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, ms)
  const onAbort = () => controller.abort()
  if (outer) {
    if (outer.aborted) controller.abort()
    else outer.addEventListener('abort', onAbort, { once: true })
  }
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    done: () => {
      clearTimeout(timer)
      outer?.removeEventListener('abort', onAbort)
    },
  }
}

function isErrorBody(value: unknown): value is ErrorBody {
  const err = (value as ErrorBody | null)?.error
  return !!err && typeof err.code === 'string' && typeof err.message === 'string'
}

function errorFrom(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) return new ApiError(status, body.error.code, body.error.message)
  return new ApiError(status, status >= 500 ? 'internal_error' : 'bad_request', `HTTP ${status}`)
}

async function getJson<T>(path: string, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  const t = withTimeout(timeoutMs, signal)
  try {
    let res: Response
    try {
      res = await fetch(`${API_URL}${path}`, { signal: t.signal, headers: { Accept: 'application/json' } })
    } catch {
      if (signal?.aborted) throw new ApiError(0, 'aborted', 'aborted')
      if (t.timedOut()) throw new ApiError(0, 'client_timeout', 'request timed out')
      throw new ApiError(0, 'network', 'could not reach the server')
    }
    const body: unknown = await res.json().catch(() => null)
    if (!res.ok) throw errorFrom(res.status, body)
    return body as T
  } finally {
    t.done()
  }
}

/** First API version that fits circles to detections (Detection.circle). */
const CIRCLES_FROM = [2, 0] as const
/** First API version whose full pipeline uses SEC by default on raw records. */
const SEC_DEFAULT_FROM = [2, 2] as const

/** True when api_version (e.g. "2.1.0") is `from` or later. Anything unreadable counts as older. */
function versionAtLeast(apiVersion: string | null | undefined, from: readonly [number, number]): boolean {
  const m = /^(\d+)\.(\d+)/.exec(apiVersion?.trim() ?? '')
  if (!m) return false
  const major = Number(m[1])
  const minor = Number(m[2])
  return major > from[0] || (major === from[0] && minor >= from[1])
}

/**
 * True when the backend's api_version (from /health, e.g. "1.1.1" or "2.0.0") is 2.0 or
 * later. Anything unreadable counts as an older backend.
 */
export function supportsCircles(apiVersion: string | null | undefined): boolean {
  return versionAtLeast(apiVersion, CIRCLES_FROM)
}

/**
 * The gain the server uses in full mode when the request names none. API 2.2: SEC for a raw
 * record (gprMax or field data), AGC for an image. Older APIs, and an unknown input or version: AGC.
 */
export function defaultGain(kind: InputKind | null, apiVersion: string | null | undefined): GainMethod {
  if (kind == null || kind === 'image') return 'agc'
  return versionAtLeast(apiVersion, SEC_DEFAULT_FROM) ? 'sec' : 'agc'
}

export function getHealth(signal?: AbortSignal, timeoutMs = 20_000) {
  return getJson<Health>('/health', timeoutMs, signal)
}

/**
 * GET /samples?include=catalog: the featured samples and the catalog (API 2.1; plain /samples
 * lists only the featured ones). An API older than 2.1 answers 400 to the query, so ask again
 * without it.
 */
export async function getSamples(signal?: AbortSignal) {
  try {
    return await getJson<Sample[]>('/samples?include=catalog', 20_000, signal)
  } catch (e) {
    if (e instanceof ApiError && e.status === 400) return getJson<Sample[]>('/samples', 20_000, signal)
    throw e
  }
}

/**
 * GET /samples/{id}/result (API 2.1): the stored result of a sample's default setup, returned
 * at once (no queue). Older APIs answer 404 (not_found); callers then run the sample as usual.
 */
export function sampleResult(id: string, signal?: AbortSignal) {
  return getJson<RunResponse>(`/samples/${encodeURIComponent(id)}/result`, 30_000, signal)
}

export interface RunRequest {
  file?: File
  sampleId?: string
  mode: Mode
  metadata: MetadataInput
  /** Enabled steps, in run order. Absent: the server runs every step (the 1.1 request). */
  steps?: StepName[]
  /**
   * Sent only when it differs from the server's default for the input (see defaultGain).
   * The three SEC numbers go only with 'sec'.
   */
  gain_method?: GainMethod
  sec_attenuation_db_m?: number
  sec_max_gain_db?: number
  sec_power?: number
  /**
   * Run migration after detection. Absent on an ordinary run: the server migrates
   * when the trace spacing and time window are known (and a stored sample still
   * matches). True only when showing Depth asks for a result that was made
   * without migration. The Outputs checkboxes never send false. API 1.1, and an
   * image in detector mode, never receive the field.
   */
  migrate?: boolean
}

/** Inclusive ranges and the value the API uses when a SEC field is blank or out of range. */
const SEC_LIMITS = {
  sec_attenuation_db_m: { min: 0, max: 100, fallback: 2 },
  sec_max_gain_db: { min: 0, max: 120, fallback: 60 },
  sec_power: { min: 0, max: 2, fallback: 1 },
} as const

function secNumber(raw: string, min: number, max: number, fallback: number): number {
  // Number('') is 0: a blank field must give the fallback, not zero.
  if (raw.trim() === '') return fallback
  const n = Number(raw.trim())
  if (!Number.isFinite(n) || n < min || n > max) return fallback
  return n
}

/**
 * The processing form fields for one run.
 * Nothing is sent when the server would do this anyway: API 1.1, detector mode,
 * or (in full mode) every step that applies ticked with the default gain. An image never
 * sends time_zero; with the other four ticked and AGC that is still "send nothing".
 * gain_method is sent only when Gain is ticked and the method is not the default for this
 * input and API (see defaultGain): agc for a raw record on API 2.2, sec elsewhere. SEC on
 * API 2.2 raw records is sent only when a SEC number differs from the server's.
 */
export function processingFields(
  choice: StepChoice | null | undefined,
  kind: InputKind | null,
  mode: Mode,
  apiVersion: string | null | undefined,
): Pick<RunRequest, 'steps' | 'gain_method' | 'sec_attenuation_db_m' | 'sec_max_gain_db' | 'sec_power'> {
  if (!supportsCircles(apiVersion) || mode !== 'full') return {}
  const picked = copyStepChoice(choice)
  const applicable = STEP_NAMES.filter((s) => !(s === 'time_zero' && kind === 'image'))
  const enabled = applicable.filter((s) => picked.enabled.includes(s))
  const out: Pick<RunRequest, 'steps' | 'gain_method' | 'sec_attenuation_db_m' | 'sec_max_gain_db' | 'sec_power'> = {}
  if (enabled.length !== applicable.length) out.steps = STEP_NAMES.filter((s) => enabled.includes(s))
  if (!enabled.includes('gain')) return out
  const fallback = defaultGain(kind, apiVersion)
  if (picked.gain === 'agc') {
    if (fallback === 'sec') out.gain_method = 'agc'
    return out
  }
  const sec = {
    sec_attenuation_db_m: secNumber(picked.sec_attenuation_db_m, SEC_LIMITS.sec_attenuation_db_m.min, SEC_LIMITS.sec_attenuation_db_m.max, SEC_LIMITS.sec_attenuation_db_m.fallback),
    sec_max_gain_db: secNumber(picked.sec_max_gain_db, SEC_LIMITS.sec_max_gain_db.min, SEC_LIMITS.sec_max_gain_db.max, SEC_LIMITS.sec_max_gain_db.fallback),
    sec_power: secNumber(picked.sec_power, SEC_LIMITS.sec_power.min, SEC_LIMITS.sec_power.max, SEC_LIMITS.sec_power.fallback),
  }
  // SEC is already the default here: send it only with numbers of the user's own.
  const serverSec =
    fallback === 'sec' &&
    sec.sec_attenuation_db_m === SEC_LIMITS.sec_attenuation_db_m.fallback &&
    sec.sec_max_gain_db === SEC_LIMITS.sec_max_gain_db.fallback &&
    sec.sec_power === SEC_LIMITS.sec_power.fallback
  if (!serverSec) Object.assign(out, { gain_method: 'sec' as const }, sec)
  return out
}

export function buildRunForm(req: RunRequest): FormData {
  if (!!req.file === !!req.sampleId) throw new Error('exactly one of file or sampleId')
  const form = new FormData()
  if (req.file) form.append('file', req.file, req.file.name)
  if (req.sampleId) form.append('sample_id', req.sampleId)
  form.append('mode', req.mode)
  if (Object.keys(req.metadata).length > 0) form.append('metadata', JSON.stringify(req.metadata))
  // An empty list is meaningful (run no step); a missing field means every step.
  if (req.steps != null) form.append('steps', JSON.stringify(req.steps))
  if (req.gain_method === 'agc') form.append('gain_method', 'agc')
  if (req.gain_method === 'sec') {
    form.append('gain_method', 'sec')
    if (req.sec_attenuation_db_m != null) form.append('sec_attenuation_db_m', String(req.sec_attenuation_db_m))
    if (req.sec_max_gain_db != null) form.append('sec_max_gain_db', String(req.sec_max_gain_db))
    if (req.sec_power != null) form.append('sec_power', String(req.sec_power))
  }
  if (req.migrate != null) form.append('migrate', req.migrate ? 'true' : 'false')
  return form
}

export interface RunOptions {
  signal?: AbortSignal
  /** Upload progress 0–1; called with 1 when the body has been sent. */
  onUploadProgress?: (fraction: number) => void
  /** Called when the upload is complete and the server is working. */
  onUploaded?: () => void
  timeoutMs?: number
}

/**
 * POST /run. Uses XMLHttpRequest, not fetch, because only XHR reports upload
 * progress in all current browsers.
 */
export function postRun(req: RunRequest, opts: RunOptions = {}): Promise<RunResponse> {
  const form = buildRunForm(req)
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_URL}/run`)
    xhr.responseType = 'json'
    xhr.timeout = opts.timeoutMs ?? 150_000
    xhr.setRequestHeader('Accept', 'application/json')

    const onAbort = () => xhr.abort()
    opts.signal?.addEventListener('abort', onAbort, { once: true })
    const cleanup = () => opts.signal?.removeEventListener('abort', onAbort)

    // Upload listeners make the browser send a CORS preflight, so only add them for file uploads.
    if (req.file) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) opts.onUploadProgress?.(e.loaded / e.total)
      }
      xhr.upload.onload = () => {
        opts.onUploadProgress?.(1)
        opts.onUploaded?.()
      }
    }
    xhr.onload = () => {
      cleanup()
      const body: unknown = xhr.response
      if (xhr.status >= 200 && xhr.status < 300 && body) resolve(body as RunResponse)
      else reject(errorFrom(xhr.status, body))
    }
    xhr.onerror = () => {
      cleanup()
      reject(new ApiError(0, 'network', 'could not reach the server'))
    }
    xhr.ontimeout = () => {
      cleanup()
      reject(new ApiError(0, 'client_timeout', 'request timed out'))
    }
    xhr.onabort = () => {
      cleanup()
      reject(new ApiError(0, 'aborted', 'aborted'))
    }
    if (opts.signal?.aborted) {
      cleanup()
      reject(new ApiError(0, 'aborted', 'aborted'))
      return
    }
    xhr.send(form)
  })
}
