import { describe, expect, it } from 'vitest'
import type { Sample } from './types'
import { DEFAULT_SETTINGS, allowedMode, isCatalogSample, listedSamples, normalizeSettings, toggleMode, withAddedSample, withoutAddedSample } from './settings'

function sample(id: string, featured?: boolean): Sample {
  return {
    id,
    name: id,
    kind: 'gprmax',
    default_mode: 'full',
    citation: '',
    description: '',
    ...(featured === undefined ? {} : { featured }),
  }
}

describe('normalizeSettings', () => {
  it('falls back to the defaults for junk', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(normalizeSettings({ showSamples: 'yes', modes: 3 })).toEqual(DEFAULT_SETTINGS)
  })
  it('keeps valid values', () => {
    expect(normalizeSettings({ showSamples: false, modes: { full: false, detector: true }, addedSamples: ['a', 'a', '', 2, 'b'] })).toEqual({
      showSamples: false,
      modes: { full: false, detector: true },
      addedSamples: ['a', 'b'],
    })
  })
  it('never stores both modes off', () => {
    expect(normalizeSettings({ modes: { full: false, detector: false } }).modes).toEqual({ full: true, detector: true })
  })
})

describe('allowedMode', () => {
  const onlyDetector = { ...DEFAULT_SETTINGS, modes: { full: false, detector: true } }
  it('keeps the preferred mode when it is on', () => {
    expect(allowedMode('full', DEFAULT_SETTINGS)).toBe('full')
  })
  it('switches to the mode that is on', () => {
    expect(allowedMode('full', onlyDetector)).toBe('detector')
  })
})

describe('toggleMode', () => {
  it('turns a mode off', () => {
    expect(toggleMode(DEFAULT_SETTINGS, 'full').modes).toEqual({ full: false, detector: true })
  })
  it('refuses to turn off the last mode', () => {
    const one = toggleMode(DEFAULT_SETTINGS, 'full')
    expect(toggleMode(one, 'detector')).toBe(one)
  })
  it('keeps the added samples when a mode changes', () => {
    const withOne = withAddedSample(DEFAULT_SETTINGS, 'wall')
    expect(toggleMode(withOne, 'detector').addedSamples).toEqual(['wall'])
  })
})

describe('added catalog samples', () => {
  const all = [sample('feat', true), sample('old'), sample('wall', false), sample('void', false)]

  it('treats only featured: false as catalog', () => {
    expect(all.filter(isCatalogSample).map((s) => s.id)).toEqual(['wall', 'void'])
  })

  it('lists featured samples, then the ones this browser added, in that order', () => {
    expect(listedSamples(all, ['void', 'missing', 'wall']).map((s) => s.id)).toEqual(['feat', 'old', 'void', 'wall'])
  })

  it('adds once and removes by id', () => {
    const once = withAddedSample(withAddedSample(DEFAULT_SETTINGS, 'wall'), 'wall')
    expect(once.addedSamples).toEqual(['wall'])
    expect(withoutAddedSample(once, 'wall').addedSamples).toEqual([])
    expect(withoutAddedSample(once, 'other')).toBe(once)
  })
})
