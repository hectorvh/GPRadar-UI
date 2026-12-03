import { describe, expect, it } from 'vitest'
import { runResult20 } from '../lib/fixtures'
import { FOCUS_CHECK_M, focusDistance_m, migrationCaption, migrationChoice, migrationTabTitle } from './MigrationView'

describe('migration', () => {
  it('builds the caption from the velocity', () => {
    expect(migrationCaption(0.11)).toBe('Migrated after detection with v = 0.110 m/ns (εr 7.4); constant velocity, zero offset assumed.')
    expect(migrationCaption(0.1)).toBe('Migrated after detection with v = 0.100 m/ns (εr 9.0); constant velocity, zero offset assumed.')
  })

  it('measures the distance from the circle top to the migrated focus', () => {
    expect(focusDistance_m(0, 0, { x_m: 0.3, depth_m: 0.4 })).toBeCloseTo(0.5)
    const edge = focusDistance_m(0, 0, { x_m: 0.1, depth_m: 0 })
    expect(edge).toBeCloseTo(0.1)
    expect(edge != null && Math.round(edge * 1000) / 1000 > FOCUS_CHECK_M).toBe(false)
    expect(Math.round(0.5 * 1000) / 1000 > FOCUS_CHECK_M).toBe(true)
    expect(focusDistance_m(1, 0.5, null)).toBeNull()
    expect(focusDistance_m(null, 0.5, { x_m: 1, depth_m: 0.5 })).toBeNull()
  })

  it('disables the tab with the server warning, and keeps the checkbox on unless migration was turned off', () => {
    const run = runResult20()
    expect(migrationTabTitle({ ...run, images: { ...run.images, migrated_png: 'TUlH' } })).toBeNull()
    expect(migrationTabTitle({ ...run, warnings: ['migration skipped: it needs trace spacing and time window'] })).toBe(
      'migration skipped: it needs trace spacing and time window',
    )
    expect(migrationTabTitle(run)).toBe('Migration was not run')
    expect(migrationChoice(run)).toBe(false)
    expect(migrationChoice({ ...run, warnings: ['migration skipped: images are not migrated in detector mode'] })).toBe(true)
    expect(migrationChoice({ ...run, api_version: '1.1', images: { processed_png: '' } })).toBe(true)
  })
})
