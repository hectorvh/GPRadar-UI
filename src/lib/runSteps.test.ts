import { describe, expect, it } from 'vitest'
import { runResult, runResult20 } from './fixtures'
import { holdsDepth, holdsPipes } from './runSteps'

describe('holdsDepth / holdsPipes', () => {
  it('a depth axis or a migrated image is enough for Depth and migration', () => {
    expect(holdsDepth(runResult20())).toBe(true)
    const migrated = runResult20()
    migrated.axes = { ...migrated.axes, depth: null }
    migrated.images = { ...migrated.images, migrated_png: 'abc' }
    expect(holdsDepth(migrated)).toBe(true)
    const bare = runResult20()
    bare.axes = { ...bare.axes, depth: null }
    expect(holdsDepth(bare)).toBe(false)
    expect(holdsDepth(runResult())).toBe(false)
  })

  it('a circle fit is enough for Pipe estimation', () => {
    expect(holdsPipes(runResult20())).toBe(true)
    expect(holdsPipes(runResult())).toBe(false)
  })
})
