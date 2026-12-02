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

async function finishRun(n: number, r: RunResponse = runResult(`utility_${n}.png`)) {
  await act(async () => runs[n].finish({ ...r, run_id: `run-${n}` }))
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

const rerunButton = () =>
  [...document.querySelectorAll<HTMLButtonElement>('aside button')].find((b) => b.textContent === 'Re-run with these values')
const input = (f: string) => document.getElementById(`m-${f}`) as HTMLInputElement
const badge = (f: string) => document.querySelector(`label[for="m-${f}"] [data-source]`)?.textContent ?? null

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
    await finishRun(0)
    expect(saved()).toEqual([legacy])

    await setFrequency('250')
    await act(async () => rerunButton()!.click())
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

/** A result whose metadata came from all three sources (and one field the run had no value for). */
const RESOLVED: RunResponse = {
  ...runResult('utility.png'),
  mode: 'detector',
  metadata: {
    frequency_mhz: { value: 400, source: 'default' },
    time_window_ns: { value: 52.5, source: 'file' },
    trace_spacing_m: { value: null, source: 'default' },
    velocity_m_ns: { value: 0.12, source: 'user' },
  },
}

describe('setup of a shown result', () => {
  beforeEach(async () => {
    await pickSample()
    await finishRun(0, RESOLVED)
  })

  it('shows the panel open, prefilled with the values the run used and their sources', () => {
    expect(document.querySelector('aside[aria-label="Processing and metadata"]')).not.toBeNull()
    expect(document.querySelector('#meta-fields')).not.toBeNull()
    expect(input('frequency_mhz').value).toBe('400')
    expect(input('time_window_ns').value).toBe('52.5')
    expect(input('trace_spacing_m').value).toBe('')
    expect(input('trace_spacing_m').placeholder).toBe('from file')
    expect(input('velocity_m_ns').value).toBe('0.12')
    expect(['frequency_mhz', 'time_window_ns', 'trace_spacing_m', 'velocity_m_ns'].map(badge)).toEqual(['default', 'file', null, 'you'])
    // the mode is in the same panel, above the metadata
    const panel = document.querySelector('aside[aria-label="Processing and metadata"]')!
    expect(panel.querySelector('[aria-label="Processing mode"]')!.compareDocumentPosition(input('frequency_mhz')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('enables "Re-run with these values" once a value changes, and sends what the user set', async () => {
    expect(rerunButton()?.disabled).toBe(true)
    await setFrequency('250')
    expect(badge('frequency_mhz')).toBe('you')
    expect(rerunButton()?.disabled).toBe(false)
    await act(async () => rerunButton()!.click())
    // the edited field and the one the run already had from the user; file and default values are resolved again
    expect(runs[1].req).toMatchObject({ sampleId: 'u', mode: 'detector', metadata: { frequency_mhz: 250, velocity_m_ns: 0.12 } })
    expect(Object.keys(runs[1].req.metadata).sort()).toEqual(['frequency_mhz', 'velocity_m_ns'])
  })

  it('a change of mode alone also enables Re-run and is sent', async () => {
    const full = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Processing mode"] button')].find((b) => b.textContent === 'Full pipeline')!
    await act(async () => full.click())
    expect(rerunButton()?.disabled).toBe(false)
    await act(async () => rerunButton()!.click())
    expect(runs[1].req.mode).toBe('full')
  })

  it('validation errors block the re-run (5 MHz is outside the API range)', async () => {
    await setFrequency('5')
    expect(input('frequency_mhz').getAttribute('aria-invalid')).toBe('true')
    expect(rerunButton()?.disabled).toBe(true)
    await setFrequency('400.5')
    expect(rerunButton()?.disabled).toBe(false)
  })

  it('Reset restores the values of the shown result', async () => {
    await setFrequency('250')
    const reset = [...document.querySelectorAll<HTMLButtonElement>('aside button')].find((b) => b.textContent === 'Reset')!
    await act(async () => reset.click())
    expect(input('frequency_mhz').value).toBe('400')
    expect(badge('frequency_mhz')).toBe('default')
    expect(rerunButton()?.disabled).toBe(true)
    expect([...document.querySelectorAll('aside button')].some((b) => b.textContent === 'Reset')).toBe(false)
  })
})
