import { describe, expect, it } from 'vitest'
import type { Axes } from './types'
import { depthAspect, depthCaption, depthFrameStyle } from './format'

const fiveByTwo: Axes = {
  x: { unit: 'm', min: 0, max: 5 },
  y: { unit: 'ns', min: 0, max: 40 },
  depth: { unit: 'm', min: 0, max: 2, velocity_m_ns: 0.11 },
}

describe('depth axis', () => {
  it('writes the velocity and the εr that belongs to it', () => {
    expect(depthCaption(0.11)).toBe('v = 0.110 m/ns (εr 7.4), constant velocity, approximate')
    expect(depthCaption(0.1)).toBe('v = 0.100 m/ns (εr 9.0), constant velocity, approximate')
  })

  it('computes a 1:1 aspect: 5 m across and 2 m down is 2.5', () => {
    expect(depthAspect(0, 5, 0, 2)).toBe(2.5)
    expect(depthAspect(1, 6, 0.5, 2.5)).toBe(2.5)
    expect(depthAspect(0, 5, 2, 2)).toBeNull()
    // 800×200 px would be 4:1; 1:1 ignores that and uses 5 m / 2 m, and scrolls because 2.5 is wide
    const frame = depthFrameStyle(fiveByTwo, true, 800, 200)
    expect(frame.aspect).toBe('5 / 2')
    expect(frame.scroll).toBe(true)
    expect(frame.frameWidth).toBe('calc(min(50dvh, 360px) * 2.5)')
    expect(depthFrameStyle(fiveByTwo, false, 800, 200).aspect).toBe('800 / 200')
  })
})