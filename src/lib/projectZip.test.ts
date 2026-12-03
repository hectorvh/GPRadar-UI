import { unzipSync, strFromU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import { runResult, runResult20 } from './fixtures'
import type { Analysis, Project } from './library'
import { projectZip } from './projectZip'

const project: Project = { id: 'p', name: 'Campus survey', createdAt: 0, updatedAt: 0, pinned: false, archived: false }
const analysis = (name: string): Analysis => ({
  id: name,
  name,
  createdAt: 0,
  updatedAt: 0,
  pinned: false,
  archived: false,
  projectId: 'p',
  source: { kind: 'image', label: name, sampleId: null },
  mode: 'detector',
  threshold: 0.25,
  result: runResult(`${name}.png`),
})

describe('projectZip', () => {
  it('has a CSV per analysis and a summary', async () => {
    const files = unzipSync(await projectZip(project, [analysis('line 1'), analysis('line 2')], { date: new Date('2026-11-17T12:00:00Z') }))
    expect(Object.keys(files).sort()).toEqual(['line_1/line_1.csv', 'line_2/line_2.csv', 'pipes.csv', 'summary.csv'])
    const summary = strFromU8(files['summary.csv'])
    expect(summary).toContain('# GPRadar project: Campus survey')
    expect(summary).toContain('line 1,line 1.png,image,detector,0.25,1,2,abc1234,line_1/line_1.csv,')
  })
  it('adds pipes.csv with every circle above the threshold and the analysis name; the CSVs get the circle columns', async () => {
    const pipe: Analysis = { ...analysis('pipe line'), mode: 'full', result: runResult20('pipe.out') }
    const files = unzipSync(await projectZip(project, [analysis('old 1.1'), pipe], { date: new Date('2026-12-03T12:00:00Z') }))
    const pipes = strFromU8(files['pipes.csv']).split('\n').filter((l) => l && !l.startsWith('#'))
    expect(pipes[0]).toBe(
      'analysis,file,id,confidence,circle_x_m,circle_top_depth_m,circle_centre_depth_m,circle_radius_m,circle_radius_std_m,circle_rms_ns,circle_fitted_eps_r,circle_status,circle_reason,migrated_focus_x_m,migrated_focus_depth_m',
    )
    // the 1.1 analysis has no circle; the 2.0 one has two above 0.25
    expect(pipes.slice(1).map((l) => l.split(',').slice(0, 3).join(','))).toEqual(['pipe line,pipe.out,1', 'pipe line,pipe.out,2'])
    expect(pipes[2]).toContain('radius_unresolved,apex too flat for the radius')
    const csv = strFromU8(files['pipe_line/pipe_line.csv'])
    expect(csv).toContain(',circle_x_m,')
    expect(csv).toContain(',ok,')
  })

  it('adds annotated PNGs when a renderer is given, and survives one failing', async () => {
    let n = 0
    const png = async () => {
      if (n++ === 1) throw new Error('canvas')
      return new Blob([new Uint8Array([137, 80, 78, 71])])
    }
    const files = unzipSync(await projectZip(project, [analysis('a'), analysis('b')], { png }))
    expect(files['a/a_annotated.png']).toBeDefined()
    expect(files['b/b_annotated.png']).toBeUndefined()
  })
})
