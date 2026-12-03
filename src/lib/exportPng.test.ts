import { describe, expect, it } from 'vitest'
import { pngPlan } from './exportPng'
import { runResult, runResult20 } from './fixtures'
import type { RunResponse } from './types'

/** A 2.0 full-pipeline result with a migrated image, metres across and a depth axis. */
function migrated(): RunResponse {
  const r = runResult20()
  r.mode = 'full'
  r.images = { raw_png: 'cmF3', processed_png: 'cHJv', migrated_png: 'bWln' }
  return r
}

describe('pngPlan: the PNG is the tab on screen', () => {
  it('draws each tab with its own image, axis and overlay', () => {
    const r = migrated()
    expect(pngPlan(r, 'input')).toEqual({ stage: 'input', image: 'raw', vertical: 'time', equalScale: false, overlay: 'none' })
    expect(pngPlan(r, 'preprocessing')).toEqual({ stage: 'preprocessing', image: 'processed', vertical: 'time', equalScale: false, overlay: 'none' })
    expect(pngPlan(r, 'detections')).toEqual({ stage: 'detections', image: 'processed', vertical: 'time', equalScale: false, overlay: 'boxes' })
    expect(pngPlan(r, 'depth')).toEqual({ stage: 'depth', image: 'processed', vertical: 'depth', equalScale: true, overlay: 'none' })
    expect(pngPlan(r, 'migration')).toEqual({ stage: 'migration', image: 'migrated', vertical: 'depth', equalScale: true, overlay: 'faint' })
    expect(pngPlan(r, 'pipes')).toEqual({ stage: 'pipes', image: 'processed', vertical: 'depth', equalScale: true, overlay: 'circles' })
  })

  it('falls back like the viewer when the tab cannot open', () => {
    // 1.1 detector result: no preprocessing, no depth axis, no migrated image, traces across
    const old = runResult()
    for (const stage of ['preprocessing', 'depth', 'migration', 'pipes'] as const) expect(pngPlan(old, stage).stage).toBe('detections')
    // after Run processing, before Run detection
    expect(pngPlan(migrated(), 'detections', false).stage).toBe('preprocessing')
    expect(pngPlan(migrated(), 'pipes', false).stage).toBe('preprocessing')
    expect(pngPlan(old, 'detections', false).stage).toBe('input')
  })

  it('keeps the pixel aspect on a depth tab when the x axis is traces', () => {
    const r = migrated()
    r.axes = { ...r.axes, x: { unit: 'trace', min: 0, max: 300 } }
    expect(pngPlan(r, 'depth')).toMatchObject({ stage: 'depth', equalScale: false })
    expect(pngPlan(r, 'pipes').stage).toBe('detections')
  })

  it('drops the pipe tab when pipe estimation is off', () => {
    const r = migrated()
    expect(pngPlan(r, 'pipes', true, false)).toMatchObject({ stage: 'detections', overlay: 'boxes' })
    expect(pngPlan(r, 'detections', true, false).overlay).toBe('boxes')
  })
})
