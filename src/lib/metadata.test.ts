import { describe, expect, it } from 'vitest'
import {
  EMPTY_META,
  META,
  derivedPair,
  epsRFromVelocity,
  metaChanged,
  metaSource,
  parseMetadata,
  sampleMeta,
  sentFields,
  shownMeta,
  userMeta,
  velocityFromEpsR,
} from './metadata'
import type { MetaField, MetaValue, MetadataField } from './types'

const meta = (over: Partial<Record<MetadataField, string>>) => ({ ...EMPTY_META, ...over })

describe('metadata ranges (GPRadar-API app/axes.py RANGES)', () => {
  it('match the API exactly', () => {
    expect(Object.fromEntries(Object.entries(META).map(([f, m]) => [f, [m.min, m.max]]))).toEqual({
      frequency_mhz: [10, 3000],
      time_window_ns: [1, 5000],
      trace_spacing_m: [0.001, 5],
      velocity_m_ns: [0.01, 0.3],
      eps_r: [1, 81],
      tx_rx_offset_m: [0, 2],
    })
  })

  it('rejects 5 MHz and accepts 400 MHz', () => {
    expect(parseMetadata(meta({ frequency_mhz: '5' })).errors.frequency_mhz).toBe('Between 10 and 3000.')
    expect(parseMetadata(meta({ frequency_mhz: '400' }))).toEqual({ values: { frequency_mhz: 400 }, errors: {} })
  })

  it('includes the limits, as the API does', () => {
    const { values, errors } = parseMetadata(meta({ frequency_mhz: '10', time_window_ns: '5000', trace_spacing_m: '0,001', velocity_m_ns: '0.3' }))
    expect(errors).toEqual({})
    expect(values).toEqual({ frequency_mhz: 10, time_window_ns: 5000, trace_spacing_m: 0.001, velocity_m_ns: 0.3 })
    expect(parseMetadata(meta({ trace_spacing_m: '5.01', velocity_m_ns: '0.009' })).errors).toEqual({
      trace_spacing_m: 'Between 0.001 and 5.',
      velocity_m_ns: 'Between 0.01 and 0.3.',
    })
  })
})

describe('metadata of a shown result', () => {
  const resolved: Record<MetaField, MetaValue> = {
    frequency_mhz: { value: 400, source: 'default' },
    time_window_ns: { value: 52.123456789, source: 'file' },
    trace_spacing_m: { value: null, source: 'default' },
    velocity_m_ns: { value: 0.12, source: 'user' },
  }
  const shown = shownMeta(resolved)

  it('prefills every field with the value the run used (6 significant digits, blank without one)', () => {
    expect(shown.strings).toEqual({ frequency_mhz: '400', time_window_ns: '52.1235', trace_spacing_m: '', velocity_m_ns: '0.12', eps_r: '', tx_rx_offset_m: '' })
  })

  it('badges: the run source while unchanged, user once edited, none when blank', () => {
    expect(metaSource('frequency_mhz', shown.strings, shown)).toBe('default')
    expect(metaSource('time_window_ns', shown.strings, shown)).toBe('file')
    expect(metaSource('trace_spacing_m', shown.strings, shown)).toBeNull()
    expect(metaSource('velocity_m_ns', shown.strings, shown)).toBe('user')
    expect(metaSource('time_window_ns', { ...shown.strings, time_window_ns: '60' }, shown)).toBe('user')
    expect(metaSource('frequency_mhz', meta({ frequency_mhz: '400' }), null)).toBeNull()
  })

  it("sends only what the user set: edited fields and the run's user values", () => {
    expect(metaChanged(shown.strings, shown)).toBe(false)
    expect(userMeta(shown.strings, shown)).toEqual(meta({ velocity_m_ns: '0.12' }))
    const edited = { ...shown.strings, time_window_ns: '60' }
    expect(metaChanged(edited, shown)).toBe(true)
    expect(userMeta(edited, shown)).toEqual(meta({ time_window_ns: '60', velocity_m_ns: '0.12' }))
    // before any result, everything typed is the user's
    expect(userMeta(meta({ frequency_mhz: '250' }), null)).toEqual(meta({ frequency_mhz: '250' }))
  })
})

describe('εr and velocity (API 2.0)', () => {
  const both = meta({ velocity_m_ns: '0.12', eps_r: '9', tx_rx_offset_m: '0.5' })

  it('sends only the selected half of the pair, never both', () => {
    expect(parseMetadata(both, { pair: 'eps_r', extended: true }).values).toEqual({ eps_r: 9, tx_rx_offset_m: 0.5 })
    expect(parseMetadata(both, { pair: 'velocity_m_ns', extended: true }).values).toEqual({ velocity_m_ns: 0.12, tx_rx_offset_m: 0.5 })
  })

  it('without API 2.0 sends the four 1.1 fields only (velocity, no εr or offset)', () => {
    expect(parseMetadata(both).values).toEqual({ velocity_m_ns: 0.12 })
    expect(sentFields({ pair: 'eps_r', extended: false })).not.toContain('eps_r')
  })

  it('checks the API ranges: εr 1-81, offset 0-2, only for the fields sent', () => {
    const bad = meta({ eps_r: '90', velocity_m_ns: '0.5', tx_rx_offset_m: '3' })
    expect(parseMetadata(bad, { pair: 'eps_r', extended: true }).errors).toEqual({ eps_r: 'Between 1 and 81.', tx_rx_offset_m: 'Between 0 and 2.' })
    expect(parseMetadata(bad, { pair: 'velocity_m_ns', extended: true }).errors).toEqual({
      velocity_m_ns: 'Between 0.01 and 0.3.',
      tx_rx_offset_m: 'Between 0 and 2.',
    })
  })

  it('derives the other half: v = 0.299792458 / sqrt(εr), to 3 decimals', () => {
    expect(velocityFromEpsR(9)).toBeCloseTo(0.0999308, 6)
    expect(epsRFromVelocity(velocityFromEpsR(16))).toBeCloseTo(16, 9)
    expect(derivedPair(meta({ eps_r: '9' }), 'eps_r')).toBe('0.100')
    expect(derivedPair(meta({ velocity_m_ns: '0.1' }), 'velocity_m_ns')).toBe('8.988')
    expect(derivedPair(meta({ eps_r: '200', velocity_m_ns: '0.11' }), 'eps_r')).toBe('0.110') // invalid εr: velocity's own value
    expect(derivedPair(meta({}), 'eps_r')).toBe('')
  })
})

describe('sample metadata (API 2.0 /samples)', () => {
  it('becomes the shown values with source "sample"', () => {
    const sm = sampleMeta({
      id: 'p',
      name: 'Pipe',
      kind: 'gprmax',
      default_mode: 'full',
      citation: '',
      description: '',
      metadata: { frequency_mhz: 900, eps_r: 6, note: 'assumed' },
    })!
    expect(sm.strings).toEqual(meta({ frequency_mhz: '900', eps_r: '6' }))
    expect(metaSource('eps_r', sm.strings, sm)).toBe('sample')
    expect(metaSource('time_window_ns', sm.strings, sm)).toBeNull()
    // unedited sample values are left to the API; an edit is sent
    expect(userMeta(sm.strings, sm)).toEqual(EMPTY_META)
    expect(userMeta({ ...sm.strings, eps_r: '7' }, sm)).toEqual(meta({ eps_r: '7' }))
  })

  it('is null for a sample without metadata (API 1.1)', () => {
    expect(sampleMeta({ id: 'u', name: 'U', kind: 'image', default_mode: 'detector', citation: '', description: '' })).toBeNull()
  })
})
