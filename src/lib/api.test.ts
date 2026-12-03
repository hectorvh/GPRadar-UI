import { describe, expect, it } from 'vitest'
import { supportsCircles } from './api'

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
