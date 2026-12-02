// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunRequest } from './lib/api'
import { runResult } from './lib/fixtures'
import type { Analysis } from './lib/library'
import type { RunResponse, Sample } from './lib/types'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const SAMPLES: Sample[] = [
  { id: 'u', name: 'Utility (Mendeley)', kind: 'image', default_mode: 'detector', citation: 'Mojahid et al. (2025)', description: 'Real scan' },
]

/** In-memory IndexedDB stand-in: what the library has saved. */
const db = { analyses: new Map<string, Analysis>(), projects: new Map<string, unknown>() }
vi.mock('./lib/store', () => ({
  getAll: async (s: 'analyses' | 'projects') => [...db[s].values()],
  put: async (s: 'analyses' | 'projects', row: { id: string }) => void db[s].set(row.id, row as Analysis),
  remove: async (s: 'analyses' | 'projects', id: string) => void db[s].delete(id),
}))

/** Runs wait until the test finishes them, with the request they were sent. */
const runs: { req: RunRequest; finish: (r: RunResponse) => void }[] = []
vi.mock('./lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/api')>()),
  getHealth: async () => ({ status: 'ok', api_version: '1.1.1', model: { repo: 'r', file: 'f', revision: 'abc', sha256: 's' } }),
  getSamples: async () => SAMPLES,
  postRun: (req: RunRequest) => new Promise<RunResponse>((finish) => runs.push({ req, finish })),
}))

const { default: App } = await import('./App')

/** A sample analysis saved by 1.2.x (every sample run was saved then): must stay as it is. */
const legacy: Analysis = {
  id: 'old',
  name: 'Utility (Mendeley)',
  createdAt: 1,
  updatedAt: 1,
  pinned: false,
  archived: false,
  projectId: null,
  source: { kind: 'image', label: 'Utility (Mendeley)', sampleId: 'u' },
  mode: 'detector',
  threshold: 0.25,
  result: runResult('old.png'),
}

let host: HTMLDivElement
let root: Root

const settle = () => act(async () => {})
const saved = () => [...db.analyses.values()]

async function finishRun(n: number) {
  await act(async () => runs[n].finish({ ...runResult(`utility_${n}.png`), run_id: `run-${n}` }))
  await settle()
}
/** Ctrl + Enter: runs the current input again with the current mode and metadata. */
const rerun = () => act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true })))

beforeEach(async () => {
  db.analyses = new Map([[legacy.id, structuredClone(legacy)]])
  db.projects = new Map()
  runs.length = 0
  localStorage.clear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<App />))
  for (let i = 0; i < 4; i++) await settle()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function pickSample() {
  const button = [...document.querySelectorAll<HTMLButtonElement>('nav .proj.sample')].find((b) => b.textContent?.includes('Utility'))
  expect(button).toBeDefined()
  await act(async () => button!.click())
}

async function setFrequency(v: string) {
  const input = document.getElementById('m-frequency_mhz') as HTMLInputElement
  expect(input).not.toBeNull()
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('sample runs', () => {
  it('running a sample shows the result but leaves the analyses unchanged', async () => {
    await pickSample()
    expect(runs).toHaveLength(1)
    expect(runs[0].req.sampleId).toBe('u')
    await finishRun(0)

    expect(document.querySelector('main table tbody tr')).not.toBeNull() // the result is on screen
    expect(saved()).toEqual([legacy]) // nothing new, and the old sample analysis untouched
    expect(document.querySelector('nav .proj.sample[aria-current="true"]')?.textContent).toContain('Utility')
    expect(document.querySelector('nav .proj-open[aria-current="true"]')).toBeNull()

    // Running it again with the same setup saves nothing either.
    await rerun()
    await finishRun(1)
    expect(saved()).toEqual([legacy])
  })

  it('a re-run with edited metadata is saved once, as "<name> (edited)"', async () => {
    await pickSample()
    await setFrequency('250') // edited while the first run is still going (the setup panel is open)
    await finishRun(0)
    expect(saved()).toEqual([legacy])

    await rerun()
    expect(runs[1].req.metadata).toEqual({ frequency_mhz: 250 })
    await finishRun(1)
    const added = saved().filter((a) => a.id !== legacy.id)
    expect(added).toHaveLength(1)
    expect(added[0]).toMatchObject({ name: 'Utility (Mendeley) (edited)', source: { sampleId: 'u' }, projectId: null })
    expect(saved().find((a) => a.id === legacy.id)).toEqual(legacy)

    // From then on it is an ordinary analysis: another run updates it, no new one.
    await rerun()
    await finishRun(2)
    const after = saved().filter((a) => a.id !== legacy.id)
    expect(after).toHaveLength(1)
    expect(after[0].id).toBe(added[0].id)
    expect(after[0].result.run_id).toBe('run-2')
    expect(document.querySelector('nav .proj-open[aria-current="true"]')?.textContent).toContain('(edited)')
  })
})
