import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, buildRunForm, getSamples, processingFields, supportsCircles } from './api'
import { DEFAULT_STEP_CHOICE, type StepChoice } from './types'

describe('supportsCircles (api_version from /health)', () => {
  it('is false for 1.x backends', () => {
    for (const v of ['1.1', '1.1.0', '1.1.1', '1.10.0']) expect(supportsCircles(v)).toBe(false)
  })

  it('is true from 2.0 on', () => {
    for (const v of ['2.0', '2.0.0', '2.1.3', '3.0.0', ' 2.0.0 ']) expect(supportsCircles(v)).toBe(true)
  })

  it('is false when the version is missing or unreadable', () => {
    for (const v of [null, undefined, '', 'v2', 'two']) expect(supportsCircles(v)).toBe(false)
  })
})

const file = new File(['x'], 'scan.png', { type: 'image/png' })

function choice(extra: Partial<StepChoice> = {}): StepChoice {
  return { ...DEFAULT_STEP_CHOICE, enabled: [...DEFAULT_STEP_CHOICE.enabled], ...extra }
}

describe('processing form fields', () => {
  it('sends no steps field when every step is ticked and gain is AGC', () => {
    expect(processingFields(choice(), 'gprmax', 'full', true)).toEqual({})
    const form = buildRunForm({ file, mode: 'full', metadata: {} })
    expect(form.get('steps')).toBeNull()
    expect(form.get('gain_method')).toBeNull()
    expect(form.get('sec_attenuation_db_m')).toBeNull()
  })

  it('sends only the enabled steps, in run order', () => {
    const fields = processingFields(choice({ enabled: ['gain', 'time_zero', 'bandpass'] }), 'gprmax', 'full', true)
    expect(fields.steps).toEqual(['time_zero', 'bandpass', 'gain'])
    expect(fields.gain_method).toBeUndefined()
    expect(buildRunForm({ file, mode: 'full', metadata: {}, ...fields }).get('steps')).toBe('["time_zero","bandpass","gain"]')
  })

  it('sends the SEC values only when SEC is selected and Gain stays ticked', () => {
    const sec = processingFields(choice({ gain: 'sec', sec_attenuation_db_m: '3.5' }), 'gprmax', 'full', true)
    expect(sec.steps).toBeUndefined()
    expect(sec).toMatchObject({ gain_method: 'sec', sec_attenuation_db_m: 3.5, sec_max_gain_db: 60, sec_power: 1 })
    const form = buildRunForm({ file, mode: 'full', metadata: {}, ...sec })
    expect(form.get('steps')).toBeNull()
    expect(form.get('gain_method')).toBe('sec')
    expect(form.get('sec_attenuation_db_m')).toBe('3.5')
    expect(form.get('sec_max_gain_db')).toBe('60')
    expect(form.get('sec_power')).toBe('1')

    const gainOff = processingFields(choice({ gain: 'sec', enabled: ['time_zero', 'dewow', 'background', 'bandpass'] }), 'gprmax', 'full', true)
    expect(gainOff.steps).toEqual(['time_zero', 'dewow', 'background', 'bandpass'])
    expect(gainOff.gain_method).toBeUndefined()
    expect(gainOff.sec_attenuation_db_m).toBeUndefined()
  })

  it('maps the migrate checkbox to the request field', () => {
    expect(buildRunForm({ file, mode: 'full', metadata: {}, migrate: true }).get('migrate')).toBe('true')
    expect(buildRunForm({ file, mode: 'full', metadata: {}, migrate: false }).get('migrate')).toBe('false')
    // Ticked is the server default, so the field is left off and a stored sample still matches.
    expect(buildRunForm({ file, mode: 'full', metadata: {} }).get('migrate')).toBeNull()
  })

  it('sends nothing for detector mode, an API 1.1 backend, and an image with its other steps on', () => {
    expect(processingFields(choice({ enabled: ['dewow'] }), 'gprmax', 'detector', true)).toEqual({})
    expect(processingFields(choice({ enabled: ['dewow'] }), 'gprmax', 'full', false)).toEqual({})
    expect(processingFields(choice(), 'image', 'full', true)).toEqual({})
    expect(processingFields(choice({ enabled: ['time_zero', 'dewow', 'gain'] }), 'image', 'full', true).steps).toEqual(['dewow', 'gain'])
  })
})

describe('getSamples (catalog)', () => {
  const featured = [{ id: 'u', name: 'Utility', featured: true }]
  const all = [...featured, { id: 'c', name: 'Catalog', featured: false }]
  const reply = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body })
  const paths: string[] = []

  /** A server: answers each path with the given status and body. */
  function server(routes: Record<string, [number, unknown]>) {
    paths.length = 0
    vi.stubGlobal('fetch', async (url: string) => {
      const path = url.replace(/^https?:\/\/[^/]+/, '')
      paths.push(path)
      const [status, body] = routes[path] ?? [404, { error: { code: 'not_found', message: 'Not Found' } }]
      return reply(status, body)
    })
  }

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('asks for the catalog too (API 2.1)', async () => {
    server({ '/samples?include=catalog': [200, all], '/samples': [200, featured] })
    expect(await getSamples()).toEqual(all)
    expect(paths).toEqual(['/samples?include=catalog'])
  })

  it('asks again without the query when an older API answers 400', async () => {
    server({ '/samples?include=catalog': [400, { error: { code: 'bad_request', message: 'unknown query parameter' } }], '/samples': [200, featured] })
    expect(await getSamples()).toEqual(featured)
    expect(paths).toEqual(['/samples?include=catalog', '/samples'])
  })

  it('does not ask again on other errors', async () => {
    server({ '/samples?include=catalog': [500, { error: { code: 'internal_error', message: 'boom' } }], '/samples': [200, featured] })
    await expect(getSamples()).rejects.toBeInstanceOf(ApiError)
    expect(paths).toEqual(['/samples?include=catalog'])
  })
})
