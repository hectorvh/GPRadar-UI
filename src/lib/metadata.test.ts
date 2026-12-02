import { describe, expect, it } from 'vitest'
import { EMPTY_META, META, metaChanged, metaSource, parseMetadata, shownMeta, userMeta } from './metadata'
import type { MetaField, MetaValue } from './types'

const meta = (over: Partial<Record<MetaField, string>>) => ({ ...EMPTY_META, ...over })

describe('metadata ranges (GPRadar-API app/axes.py RANGES)', () => {
  it('match the API exactly', () => {
    expect(Object.fromEntries(Object.entries(META).map(([f, m]) => [f, [m.min, m.max]]))).toEqual({
      frequency_mhz: [10, 3000],
      time_window_ns: [1, 5000],
      trace_spacing_m: [0.001, 5],
      velocity_m_ns: [0.01, 0.3],
    })
  })

  it('rejects 5 MHz and accepts 400 MHz', () => {
    expect(parseMetadata(meta({ frequency_mhz: '5' })).errors.frequency_mhz).toBe('Between 10 and 3000.')
    expect(parseMetadata(meta({ frequency_mhz: '400' }))).toEqual({ values: { frequency_mhz: 400 }, errors: {} })
  })

  it('includes the limits, as the API does', () => {
    const { values, errors } = parseMetadata({ frequency_mhz: '10', time_window_ns: '5000', trace_spacing_m: '0,001', velocity_m_ns: '0.3' })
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
    expect(shown.strings).toEqual({ frequency_mhz: '400', time_window_ns: '52.1235', trace_spacing_m: '', velocity_m_ns: '0.12' })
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
