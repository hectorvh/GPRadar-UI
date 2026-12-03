import { describe, expect, it } from 'vitest'
import { runResult } from './fixtures'
import { DEFAULT_STEP_CHOICE } from './types'
import {
  analysesOf,
  analysesToPrune,
  editedSampleName,
  independentAnalyses,
  nextName,
  sameSetup,
  shownCount,
  singleRunOutcome,
  sortItems,
  uniqueStems,
  type Analysis,
  type Project,
  type RunSetup,
} from './library'

const an = (id: string, updatedAt: number, extra: Partial<Analysis> = {}): Analysis => ({
  id,
  name: id,
  createdAt: updatedAt,
  updatedAt,
  pinned: false,
  archived: false,
  projectId: null,
  source: { kind: 'image', label: id, sampleId: null },
  mode: 'detector',
  threshold: 0.25,
  result: runResult(`${id}.png`),
  ...extra,
})
const pr = (id: string): Project => ({ id, name: id, createdAt: 0, updatedAt: 0, pinned: false, archived: false })

describe('library helpers', () => {
  it('sorts pinned first, then newest', () => {
    expect(sortItems([an('a', 1), an('b', 3), an('c', 2, { pinned: true })]).map((x) => x.id)).toEqual(['c', 'b', 'a'])
  })
  it('lists a project in the order analyses were added', () => {
    const list = [an('b', 5, { projectId: 'p', createdAt: 2 }), an('a', 1, { projectId: 'p', createdAt: 1 }), an('x', 9)]
    expect(analysesOf(list, 'p').map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('treats analyses of a deleted project as independent', () => {
    const list = [an('a', 1, { projectId: 'gone' }), an('b', 1, { projectId: 'p' }), an('c', 1)]
    expect(independentAnalyses(list, [pr('p')]).map((x) => x.id)).toEqual(['a', 'c'])
  })
  it('never prunes pinned analyses or analyses in a project', () => {
    const list = [an('pin', 1, { pinned: true }), an('inproj', 1, { projectId: 'p' }), an('old', 2), an('new', 3)]
    expect(analysesToPrune(list, 3)).toEqual(['old'])
  })
  it('counts detections at the analysis threshold', () => {
    expect(shownCount(an('a', 1))).toBe(1)
  })
  it('finds the next free name', () => {
    expect(nextName('Project', ['Project 1', 'Project 3'])).toBe('Project 2')
  })
  it('makes safe, unique file stems', () => {
    expect(uniqueStems(['scan a.png', 'scan a.jpg', 'Ü/../x'])).toEqual(['scan_a', 'scan_a_2', 'x'])
  })
})

describe('single runs and samples', () => {
  const first: RunSetup = { mode: 'detector', metadata: {} }
  const edited: RunSetup = { mode: 'detector', metadata: { frequency_mhz: 250 } }

  it('compares mode and metadata values', () => {
    expect(sameSetup(first, { mode: 'detector', metadata: {} })).toBe(true)
    expect(sameSetup(edited, { mode: 'detector', metadata: { frequency_mhz: 250 } })).toBe(true)
    expect(sameSetup(first, edited)).toBe(false)
    expect(sameSetup(first, { mode: 'full', metadata: {} })).toBe(false)
    expect(sameSetup(edited, { mode: 'detector', metadata: { frequency_mhz: 400 } })).toBe(false)
  })

  it('treats a missing step choice as every step and AGC', () => {
    const base: RunSetup = { mode: 'full', metadata: {} }
    expect(sameSetup(base, { ...base, steps: DEFAULT_STEP_CHOICE })).toBe(true)
    expect(sameSetup(base, { ...base, steps: { ...DEFAULT_STEP_CHOICE, enabled: ['dewow', 'gain'] } })).toBe(false)
    expect(sameSetup(base, { ...base, steps: { ...DEFAULT_STEP_CHOICE, gain: 'sec' } })).toBe(false)
    expect(sameSetup(base, { ...base, steps: { ...DEFAULT_STEP_CHOICE, sec_attenuation_db_m: '4' } })).toBe(false)
  })

  it('does not save a sample run with the setup it was first run with', () => {
    const base = { analysisId: null, sampleId: 'u', setup: first }
    expect(singleRunOutcome({ ...base, firstSampleSetup: null })).toEqual({ kind: 'skip' })
    expect(singleRunOutcome({ ...base, firstSampleSetup: first })).toEqual({ kind: 'skip' })
  })

  it('saves a sample re-run with an edited mode or metadata', () => {
    expect(singleRunOutcome({ analysisId: null, sampleId: 'u', setup: edited, firstSampleSetup: first })).toEqual({
      kind: 'save',
      editedSample: true,
    })
    expect(
      singleRunOutcome({ analysisId: null, sampleId: 'u', setup: { mode: 'full', metadata: {} }, firstSampleSetup: first }),
    ).toEqual({ kind: 'save', editedSample: true })
    expect(editedSampleName('Utility (Mendeley)')).toBe('Utility (Mendeley) (edited)')
  })

  it('saves every upload and updates an analysis that is re-run', () => {
    expect(singleRunOutcome({ analysisId: null, sampleId: null, setup: first, firstSampleSetup: null })).toEqual({
      kind: 'save',
      editedSample: false,
    })
    expect(singleRunOutcome({ analysisId: 'a1', sampleId: 'u', setup: edited, firstSampleSetup: first })).toEqual({
      kind: 'update',
      id: 'a1',
    })
  })
})
