// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunRequest } from './lib/api'
import { runResult, runResult20 } from './lib/fixtures'
import type { Analysis } from './lib/library'
import { DEFAULT_STEP_CHOICE, type RunResponse, type Sample } from './lib/types'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const SAMPLES: Sample[] = [
  { id: 'u', name: 'Utility (Mendeley)', kind: 'image', default_mode: 'detector', citation: 'Mojahid et al. (2025)', description: 'Real scan' },
  { id: 'g', name: '400 MHz (gprMax)', kind: 'gprmax', default_mode: 'full', citation: 'Warren et al. (2016)', description: 'Simulated' },
  {
    id: 'p',
    name: 'Pipe in sand (gprMax)',
    kind: 'gprmax',
    default_mode: 'full',
    citation: 'Warren et al. (2016)',
    description: 'Simulated pipe',
    // API 2.0: what /samples says about the sample (the manifest)
    metadata: { frequency_mhz: 900, time_window_ns: 12, trace_spacing_m: 0.002, eps_r: 6, note: 'Dry sand, εr 6 assumed from the model' },
  },
  // API 2.1: samples with a stored result of their default setup
  { id: 's', name: 'Stored pipe (gprMax)', kind: 'gprmax', default_mode: 'full', citation: '', description: '', has_stored_result: true },
  { id: 'w', name: 'Slow store (gprMax)', kind: 'gprmax', default_mode: 'full', citation: '', description: '', has_stored_result: true },
  { id: 'n', name: 'Missing store (gprMax)', kind: 'gprmax', default_mode: 'full', citation: '', description: '', has_stored_result: true },
]

/** A catalog sample (featured: false). Listed by GET /samples?include=catalog only when includeCatalog is set. */
const CATALOG: Sample = {
  id: 'c',
  name: 'Catalog wall (gprMax)',
  kind: 'gprmax',
  default_mode: 'full',
  citation: 'Warren et al. (2016)',
  licence: 'CC BY 4.0',
  source: 'gprMax',
  description: 'A wall in dry sand',
  featured: false,
  has_stored_result: true,
}
/** True: an API 2.1 (knows ?include=catalog). False: an older API, which answers that query with 400. */
let includeCatalog = false
/** The /samples paths the app asked for, in order. */
const samplesRequests: string[] = []

// The real getSamples runs; only the server is stubbed. A 2.1 API lists only the featured
// samples on plain /samples, and the catalog too with ?include=catalog.
vi.stubGlobal('fetch', async (url: string) => {
  const path = url.replace(/^https?:\/\/[^/]+/, '')
  if (!path.startsWith('/samples')) throw new TypeError('no server in tests')
  samplesRequests.push(path)
  const reply = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body })
  if (path === '/samples?include=catalog') {
    return includeCatalog ? reply(200, [...SAMPLES, CATALOG]) : reply(400, { error: { code: 'bad_request', message: 'unknown query parameter: include' } })
  }
  if (path === '/samples') return reply(200, SAMPLES)
  return reply(404, { error: { code: 'not_found', message: 'Not Found' } })
})

/** GET /samples/{id}/result: 's' and 'c' answer, 'w' never does (still loading), anything else 404 (older API). */
const sampleResultCalls: string[] = []

/** The api_version the mocked /health reports (2.0.0 shows εr, velocity switch and the offset). */
let apiVersion = '1.1.1'

/** In-memory IndexedDB stand-in: what the library has saved. */
const db = { analyses: new Map<string, Analysis>(), projects: new Map<string, unknown>() }
vi.mock('./lib/store', () => ({
  getAll: async (s: 'analyses' | 'projects') => [...db[s].values()],
  put: async (s: 'analyses' | 'projects', row: { id: string }) => void db[s].set(row.id, row as Analysis),
  remove: async (s: 'analyses' | 'projects', id: string) => void db[s].delete(id),
}))

/** Runs wait until the test finishes them, with the request they were sent. */
const runs: { req: RunRequest; finish: (r: RunResponse) => void }[] = []
vi.mock('./lib/api', async (importOriginal) => {
  const api = await importOriginal<typeof import('./lib/api')>()
  return {
    ...api,
    sampleResult: (id: string) => {
      sampleResultCalls.push(id)
      if (id === 's' || id === 'c') return Promise.resolve({ ...runResult20('stored.out'), run_id: `stored-${id}` })
      if (id === 'w') return new Promise<RunResponse>(() => {})
      return Promise.reject(new api.ApiError(404, 'not_found', 'Not Found'))
    },
    getHealth: async () => ({ status: 'ok', api_version: apiVersion, model: { repo: 'r', file: 'f', revision: 'abc', sha256: 's' } }),
    postRun: (req: RunRequest) => new Promise<RunResponse>((finish) => runs.push({ req, finish })),
  }
})

/** The tab each annotated PNG was asked for. The canvas is not drawn (jsdom has none), so it rejects. */
const pngCalls: { stage: string | undefined; detected: boolean | undefined; circles: boolean | undefined }[] = []
vi.mock('./lib/exportPng', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/exportPng')>()),
  annotatedPng: (_r: RunResponse, _t: number, stage?: string, detected?: boolean, circles?: boolean) => {
    pngCalls.push({ stage, detected, circles })
    return Promise.reject(new Error('no canvas in jsdom'))
  },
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
  includeCatalog = false
  samplesRequests.length = 0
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

/** A button of the setup panel by its text. */
const panelButton = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('aside button')].find((b) => b.textContent === text)

/** A bottom nav item (phones) by its label. */
const bottomItem = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('nav[aria-label="Main"] button')].find((b) => b.textContent === label)

/**
 * Picks a sample in the side menu (phones: on the Samples page of the bottom nav); nothing runs
 * until a Run button is pressed.
 */
async function chooseSample(name = 'Utility') {
  if (bottomItem('Samples')) await act(async () => bottomItem('Samples')!.click())
  const button = [...document.querySelectorAll<HTMLButtonElement>('nav .proj.sample, .nav-page .proj.sample')].find((b) => b.textContent?.includes(name))
  expect(button).toBeDefined()
  await act(async () => button!.click())
}

/** Picks the Utility sample (detector only) and presses Run detection. */
async function pickSample() {
  await chooseSample()
  expect(runs).toHaveLength(0)
  await act(async () => panelButton('Run detection')!.click())
}

const rerunButton = () => panelButton('Run detection')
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
  it('shows no reset icons before a result exists', async () => {
    await chooseSample('400 MHz')
    await setFrequency('500')
    expect(document.querySelector('button[aria-label^="Reset "]')).toBeNull()
  })

  it('running a sample shows the result but leaves the analyses unchanged', async () => {
    await pickSample()
    expect(runs).toHaveLength(1)
    expect(runs[0].req.sampleId).toBe('u')
    await finishRun(0)

    expect(document.querySelector('main table tbody tr')).not.toBeNull() // the result is on screen
    expect(saved()).toEqual([legacy]) // nothing new, and the old sample analysis untouched
    expect(document.querySelector('nav .proj.sample[aria-current="true"]')?.textContent).toContain('Utility')
    expect(document.querySelector('nav .proj-open[aria-current="true"]')).toBeNull()

    // Running it again with the same setup is allowed, and saves nothing either.
    expect(rerunButton()?.disabled).toBe(false)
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
    await setFrequency('300')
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

  it('re-runs the same input with Run detection, sending what the user set', async () => {
    expect(rerunButton()?.disabled).toBe(false)
    await setFrequency('250')
    expect(badge('frequency_mhz')).toBe('you')
    expect(rerunButton()?.disabled).toBe(false)
    await act(async () => rerunButton()!.click())
    // the edited field and the one the run already had from the user; file and default values are resolved again
    expect(runs[1].req).toMatchObject({ sampleId: 'u', mode: 'detector', metadata: { frequency_mhz: 250, velocity_m_ns: 0.12 } })
    expect(Object.keys(runs[1].req.metadata).sort()).toEqual(['frequency_mhz', 'velocity_m_ns'])
  })

  it('a change of mode alone enables Run processing, and it is sent', async () => {
    const full = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Processing mode"] button')].find((b) => b.textContent === 'Full pipeline')!
    await act(async () => full.click())
    expect(panelButton('Run detection')?.disabled).toBe(true)
    expect(panelButton('Run processing')?.disabled).toBe(false)
    await act(async () => panelButton('Run processing')!.click())
    expect(runs[1].req.mode).toBe('full')
  })

  it('validation errors block the re-run (5 MHz is outside the API range)', async () => {
    await setFrequency('5')
    expect(input('frequency_mhz').getAttribute('aria-invalid')).toBe('true')
    expect(rerunButton()?.disabled).toBe(true)
    await setFrequency('400.5')
    expect(rerunButton()?.disabled).toBe(false)
  })

  it('a changed metadata field shows only its reset icon, and clicking it restores that field', async () => {
    const icon = (name: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="Reset ${name} to the run's value"]`)
    expect(icon('Frequency')).toBeNull()
    await setFrequency('250')
    expect(icon('Frequency')).not.toBeNull()
    expect(icon('Frequency')!.title).toBe('Back to the value used in this run (400)')
    expect(icon('Time window')).toBeNull()
    await setFrequency('180')
    const time = document.getElementById('m-time_window_ns') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(time, '10')
      time.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(icon('Time window')).not.toBeNull()
    await act(async () => icon('Frequency')!.click())
    expect(input('frequency_mhz').value).toBe('400')
    expect(badge('frequency_mhz')).toBe('default')
    expect(icon('Frequency')).toBeNull()
    expect(input('time_window_ns').value).toBe('10')
    expect(icon('Time window')).not.toBeNull()
    // Typing the run's value again hides the icon, with no Reset button left.
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(time, '52.5')
      time.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(icon('Time window')).toBeNull()
    expect(document.querySelector('button[aria-label^="Reset "]')).toBeNull()
    expect([...document.querySelectorAll('aside button')].some((b) => b.textContent === 'Reset')).toBe(false)
  })
})

describe('phones: setup sheet from the action bar while a result is shown', () => {
  /** Dialogs opened with showModal (the browser's focus trap) in this test. */
  let modal: HTMLDialogElement[]

  beforeEach(async () => {
    // 390 px wide: useBreakpoint reads matchMedia, which jsdom does not have.
    window.matchMedia = ((query: string) => {
      const max = /max-width:\s*(\d+)px/.exec(query)
      const min = /min-width:\s*(\d+)px/.exec(query)
      const matches = (!max || 390 <= Number(max[1])) && (!min || 390 >= Number(min[1]))
      return { media: query, matches, addEventListener: () => {}, removeEventListener: () => {} } as unknown as MediaQueryList
    }) as typeof window.matchMedia
    // jsdom does not scroll (phones scroll to the result when a run finishes).
    Element.prototype.scrollIntoView = () => {}
    window.scrollBy = () => {}
    // jsdom has <dialog> without showModal() / close(): the attribute and the close event are enough here.
    modal = []
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
      modal.push(this)
    }
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
    act(() => root.unmount())
    root = createRoot(host)
    await act(async () => root.render(<App />))
    for (let i = 0; i < 4; i++) await settle()
  })

  afterEach(() => {
    // @ts-expect-error: back to jsdom without matchMedia for the other tests
    window.matchMedia = undefined
  })

  it('has no right panel toggle on Home (no right panel on phones)', () => {
    expect(document.querySelector('button[aria-label="Hide setup panel"], button[aria-label="Show setup panel"]')).toBeNull()
    expect(document.querySelector('aside[aria-label="About GPRadar"]')).toBeNull()
    expect(document.querySelector('main .home-intro')).not.toBeNull()
  })

  const sheet = () => document.querySelector<HTMLDialogElement>('dialog.sheet')!
  const barButton = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('.action-bar button')].find((b) => b.textContent === label)
  async function tap(b: HTMLButtonElement) {
    await act(async () => {
      b.focus()
      b.click()
    })
  }
  /** The Utility sample (detector only) run from the action bar: its result on screen. */
  async function showUtilityResult() {
    await chooseSample('Utility')
    await tap(barButton('Run detection')!)
    expect(runs).toHaveLength(1)
    await finishRun(0, RESOLVED)
  }

  it('Setup opens the sheet with the mode, the prefilled values and their sources', async () => {
    await showUtilityResult()
    expect(document.querySelector('aside[aria-label="Processing and metadata"]')).toBeNull() // no sidebar on phones
    expect([...document.querySelectorAll('.action-bar button')].map((b) => b.textContent)).toEqual(['Setup', 'Export', 'New analysis'])
    expect(sheet().open).toBe(false)
    await tap(barButton('Setup')!)
    expect(sheet().open).toBe(true)
    expect(modal).toContain(sheet()) // opened modally: the browser traps focus in it
    expect(sheet().querySelector('[aria-label="Processing mode"]')).not.toBeNull()
    expect(sheet().querySelector('[aria-label="Processing steps"]')).toBeNull()
    expect(sheet().textContent).toContain('Only resizes and normalizes for the model. For already processed images. Use Full pipeline for raw files')
    expect((sheet().querySelector('#m-frequency_mhz') as HTMLInputElement).value).toBe('400')
    expect(badge('time_window_ns')).toBe('file')
    // the patch's Run buttons (re-run the same input at any time), as in the desktop panel
    expect([...sheet().querySelectorAll('button')].find((b) => b.textContent === 'Run detection')?.disabled).toBe(false)
    // pinned to the bottom of the sheet, as in the desktop panel
    const footer = sheet().querySelector('.sheet-body')!.lastElementChild!
    expect(footer.classList.contains('run-footer')).toBe(true)
    expect((footer as HTMLElement).style.marginTop).toBe('auto')
    expect([...footer.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Run detection'])
    expect(sheet().textContent).toContain('Depth and migration')
    expect(sheet().textContent).toContain('Pipe estimation')
    expect(sheet().textContent).not.toContain('Migrate after detection')
    const processing = [...sheet().querySelectorAll<HTMLButtonElement>('button.sec-toggle')].find((b) => b.textContent?.includes('Processing'))!
    expect(processing.getAttribute('aria-expanded')).toBe('true')
    expect(processing.textContent).not.toContain('+')
    expect(processing.textContent).not.toContain('−')
  })

  it('the sheet resets one field from its own icon, and the footer stays the Run button', async () => {
    await showUtilityResult()
    await tap(barButton('Setup')!)
    expect(sheet().querySelector('button[aria-label^="Reset "]')).toBeNull()
    await setFrequency('250')
    const icon = sheet().querySelector<HTMLButtonElement>('button[aria-label="Reset Frequency to the run\'s value"]')
    expect(icon).not.toBeNull()
    expect([...sheet().querySelectorAll('.run-footer button')].map((b) => b.textContent)).toEqual(['Run detection'])
    await act(async () => icon!.click())
    expect((sheet().querySelector('#m-frequency_mhz') as HTMLInputElement).value).toBe('400')
    expect(sheet().querySelector('button[aria-label^="Reset "]')).toBeNull()
  })

  it('Escape closes the sheet and gives focus back to the Setup button', async () => {
    await showUtilityResult()
    const setup = barButton('Setup')!
    await tap(setup)
    const field = sheet().querySelector('#m-frequency_mhz') as HTMLInputElement
    await act(async () => {
      field.focus()
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(sheet().open).toBe(false)
    expect(document.activeElement).toBe(setup)
  })

  it('an edited value turns Setup into Re-run, which runs with the edited metadata', async () => {
    await showUtilityResult()
    await tap(barButton('Setup')!)
    await setFrequency('250')
    await act(async () => void sheet().querySelector('button[aria-label="Close"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(sheet().open).toBe(false)
    expect(barButton('Setup')).toBeUndefined()
    const rerunBar = barButton('Re-run')!
    expect(rerunBar.className).toContain('primary')
    await tap(rerunBar)
    expect(runs).toHaveLength(2)
    expect(runs[1].req).toMatchObject({ sampleId: 'u', metadata: { frequency_mhz: 250, velocity_m_ns: 0.12 } })
    expect(sheet().open).toBe(false) // runs directly, without opening the sheet
  })

  it('both together: Run processing, then the bar runs detection, then Setup opens the sheet', async () => {
    const tab = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((t) => t.textContent === name)
    await chooseSample('400 MHz')
    expect(runs).toHaveLength(0)
    await tap(barButton('Run processing')!)
    expect(runs).toHaveLength(1)
    expect(runs[0].req).toMatchObject({ sampleId: 'g', mode: 'full' })
    await finishRun(0, { ...RESOLVED, mode: 'full' })

    // processed radargram on screen: the bar's run button is now the next step
    expect(tab('Preprocessing')?.getAttribute('aria-selected')).toBe('true')
    expect(barButton('Setup')).toBeUndefined()
    await tap(barButton('Run detection')!)
    expect(runs).toHaveLength(1) // the detections came with the processed radargram
    expect(tab('Detections')?.getAttribute('aria-selected')).toBe('true')
    expect(document.querySelector('.det-card')).not.toBeNull()

    // detections shown: Setup opens the sheet with the run's values
    expect([...document.querySelectorAll('.action-bar button')].map((b) => b.textContent)).toEqual(['Setup', 'Export', 'New analysis'])
    await tap(barButton('Setup')!)
    expect(sheet().open).toBe(true)
    expect(modal).toContain(sheet())
    expect((sheet().querySelector('#m-frequency_mhz') as HTMLInputElement).value).toBe('400')
  })
})

/** jsdom has no matchMedia: answer the breakpoint queries as a screen `width` px wide. */
function stubWidth(width: number) {
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*(\d+)px/.exec(query)
    const min = /min-width:\s*(\d+)px/.exec(query)
    const matches = (!max || width <= Number(max[1])) && (!min || width >= Number(min[1]))
    return { media: query, matches, addEventListener: () => {}, removeEventListener: () => {} } as unknown as MediaQueryList
  }) as typeof window.matchMedia
}

async function remountApp() {
  act(() => root.unmount())
  root = createRoot(host)
  await act(async () => root.render(<App />))
  for (let i = 0; i < 4; i++) await settle()
}

describe('phones: bottom navigation', () => {
  const items = () => [...document.querySelectorAll<HTMLButtonElement>('nav[aria-label="Main"] button')]
  const current = () => items().find((b) => b.getAttribute('aria-current') === 'page')?.textContent ?? null
  const tapItem = (label: string) => act(async () => bottomItem(label)!.click())
  const pageHeading = () => document.querySelector('.nav-page h2')?.textContent ?? null

  beforeEach(async () => {
    stubWidth(390)
    Element.prototype.scrollIntoView = () => {}
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
    await remountApp()
  })
  afterEach(() => {
    // @ts-expect-error: back to jsdom without matchMedia for the other tests
    window.matchMedia = undefined
  })

  it('has Home, Samples, Projects and Analyses in that order, Home current; no menu button, drawer or side menu', () => {
    expect(items().map((b) => b.textContent)).toEqual(['Home', 'Samples', 'Projects', 'Analyses'])
    expect(current()).toBe('Home')
    expect(items().filter((b) => b.hasAttribute('aria-current'))).toHaveLength(1)
    expect(document.querySelector('button[aria-label="Open menu"]')).toBeNull()
    expect(document.querySelector('dialog.drawer')).toBeNull()
    expect(document.querySelector('nav[aria-label="Samples and projects"]')).toBeNull()
  })

  it('Settings is a gear in the top bar; Sign in is reachable from it', async () => {
    const gear = document.querySelector<HTMLButtonElement>('header button[aria-label="Settings"]')
    expect(gear).not.toBeNull()
    await act(async () => gear!.click())
    const settings = document.querySelector('dialog[open]')!
    expect(settings.textContent).toContain('Account')
    const signIn = [...settings.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Sign in')!
    await act(async () => signIn.click())
    // The sign-in dialog replaces Settings.
    const open = [...document.querySelectorAll('dialog[open]')]
    expect(open).toHaveLength(1)
    expect(open[0].textContent).not.toContain('Processing modes')
    expect(open[0].querySelector('input[type="email"], input[autocomplete="email"], input[type="password"]')).not.toBeNull()
  })

  it('each item opens its page, with the section title as heading; Home goes back', async () => {
    await tapItem('Samples')
    expect(pageHeading()).toBe('Samples')
    expect(current()).toBe('Samples')
    expect(document.querySelectorAll('.nav-page .proj.sample').length).toBe(6)
    await tapItem('Projects')
    expect(pageHeading()).toBe('Projects')
    expect(current()).toBe('Projects')
    expect(document.querySelector('.nav-page button[aria-label="New project"]')).not.toBeNull()
    await tapItem('Analyses')
    expect(pageHeading()).toBe('Analyses')
    expect(current()).toBe('Analyses')
    expect(document.querySelector('.nav-page button[aria-label="New analysis"]')).not.toBeNull()
    expect(document.querySelector('.nav-page')?.textContent).toContain('Utility (Mendeley)') // the saved analysis
    await tapItem('Home')
    expect(pageHeading()).toBeNull()
    expect(current()).toBe('Home')
    expect(document.querySelector('main .home-intro')).not.toBeNull()
  })

  it('a sample opens from its page: Samples stays current, and the action bar sits above the nav', async () => {
    await chooseSample('400 MHz')
    expect(pageHeading()).toBeNull()
    expect(current()).toBe('Samples')
    const bar = document.querySelector('.action-bar')!
    const nav = document.querySelector('nav[aria-label="Main"]')!
    expect(bar).not.toBeNull()
    // The bar is in the main column, before the nav; the stylesheet pins it right above the nav (.layout-phone .action-bar).
    expect(bar.closest('main')).not.toBeNull()
    expect(bar.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.querySelector('.app')!.classList.contains('layout-phone')).toBe(true)
    // No action bar on the list pages.
    await tapItem('Analyses')
    expect(document.querySelector('.action-bar')).toBeNull()
  })

  it('an analysis opens from the Analyses page: Analyses is current; New analysis is Analyses too', async () => {
    await tapItem('Analyses')
    const open = [...document.querySelectorAll<HTMLButtonElement>('.nav-page button.proj-open')].find((b) => b.textContent?.includes('Utility (Mendeley)'))
    await act(async () => open!.click())
    expect(pageHeading()).toBeNull()
    expect(current()).toBe('Analyses')
    expect(document.getElementById('viewer')).not.toBeNull()

    await tapItem('Analyses')
    await act(async () => document.querySelector<HTMLButtonElement>('.nav-page button[aria-label="New analysis"]')!.click())
    expect(pageHeading()).toBeNull()
    expect(document.querySelector('section[aria-label="Input B-Scan"]')).not.toBeNull()
    expect(current()).toBe('Analyses')
  })

  it('a project opens from the Projects page: Projects is current, also in its New analysis', async () => {
    await tapItem('Projects')
    await act(async () => document.querySelector<HTMLButtonElement>('.nav-page button[aria-label="New project"]')!.click())
    expect(pageHeading()).toBeNull()
    expect(current()).toBe('Projects')
    await tapItem('Home')
    await tapItem('Projects')
    const open = [...document.querySelectorAll<HTMLButtonElement>('.nav-page button.proj-open')].find((b) => b.textContent?.includes('Project 1'))
    expect(open).toBeDefined()
    await act(async () => open!.click())
    expect(pageHeading()).toBeNull()
    expect(current()).toBe('Projects')
    const add = [...document.querySelectorAll<HTMLButtonElement>('main button')].find((b) => b.textContent?.includes('New analysis'))
    await act(async () => add!.click())
    expect(document.querySelector('header h1')?.textContent).toBe('New analysis')
    expect(current()).toBe('Projects')
  })

  it('hides Samples when Settings → View samples is off', async () => {
    localStorage.setItem('gpradar-settings', JSON.stringify({ showSamples: false }))
    await remountApp()
    expect(items().map((b) => b.textContent)).toEqual(['Home', 'Projects', 'Analyses'])
  })
})

describe('tablets and desktops keep the side menu', () => {
  afterEach(() => {
    // @ts-expect-error: back to jsdom without matchMedia for the other tests
    window.matchMedia = undefined
  })

  it('desktop: the side menu column, no bottom nav', () => {
    expect(document.querySelector('nav[aria-label="Samples and projects"]')).not.toBeNull()
    expect(document.querySelector('nav[aria-label="Main"]')).toBeNull()
  })

  it('tablet: the menu button and the side menu in the drawer, no bottom nav', async () => {
    stubWidth(800)
    await remountApp()
    expect(document.querySelector('.app')!.classList.contains('layout-tablet')).toBe(true)
    expect(document.querySelector('button[aria-label="Open menu"]')).not.toBeNull()
    expect(document.querySelector('dialog.drawer nav[aria-label="Samples and projects"]')).not.toBeNull()
    expect(document.querySelector('nav[aria-label="Main"]')).toBeNull()
    expect(document.querySelector('header button[aria-label="Settings"]')).toBeNull()
  })
})

describe('two steps in the full pipeline', () => {
  const tab = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((t) => t.textContent === name)

  it('shows nothing below step 1 until a Run button is pressed', async () => {
    await chooseSample('400 MHz')
    expect(runs).toHaveLength(0)
    expect(document.getElementById('viewer')).toBeNull()
    expect(document.querySelector('main table')).toBeNull()
  })

  it('Run processing shows the processed radargram; Run detection then shows the detections', async () => {
    await chooseSample('400 MHz')
    expect(panelButton('Run detection')?.disabled).toBe(true)
    await act(async () => panelButton('Run processing')!.click())
    expect(runs).toHaveLength(1)
    expect(runs[0].req).toMatchObject({ sampleId: 'g', mode: 'full' })
    await finishRun(0, { ...runResult('sim.png'), mode: 'full' })

    expect(document.getElementById('viewer')).not.toBeNull()
    expect(tab('Preprocessing')?.getAttribute('aria-selected')).toBe('true')
    expect(tab('Detections')?.getAttribute('aria-disabled')).toBe('true')
    expect(document.querySelector('main table')).toBeNull()
    expect(panelButton('Run processing')?.disabled).toBe(false) // re-run with the same input
    expect(panelButton('Run detection')?.disabled).toBe(false)

    await act(async () => panelButton('Run detection')!.click())
    expect(runs).toHaveLength(1) // the detections came with the processed radargram
    expect(tab('Detections')?.getAttribute('aria-selected')).toBe('true')
    expect(document.querySelector('main table tbody tr')).not.toBeNull()
    expect(panelButton('Run detection')?.disabled).toBe(true)
  })

  it('Ctrl + Enter runs the next step: processing, then detection', async () => {
    await chooseSample('400 MHz')
    await rerun()
    expect(runs).toHaveLength(1)
    await finishRun(0, { ...runResult('sim.png'), mode: 'full' })
    expect(document.querySelector('main table')).toBeNull()
    await rerun()
    expect(runs).toHaveLength(1)
    expect(document.querySelector('main table tbody tr')).not.toBeNull()
  })

  it('a changed value after processing needs processing again before detection', async () => {
    await chooseSample('400 MHz')
    await act(async () => panelButton('Run processing')!.click())
    await finishRun(0, { ...runResult('sim.png'), mode: 'full' })
    await setFrequency('250')
    expect(panelButton('Run detection')?.disabled).toBe(true)
    expect(panelButton('Run processing')?.disabled).toBe(false)
  })

  it('Detector only has a single Run detection button', async () => {
    await chooseSample('Utility')
    expect(panelButton('Run detection')).toBeDefined()
    expect(panelButton('Run processing')).toBeUndefined()
  })
})

describe('results replace step 1', () => {
  it('hides step 1 while running and once a result is shown; the panel re-runs the same input', async () => {
    await chooseSample('400 MHz')
    expect(document.querySelector('section[aria-label="Input B-Scan"]')).not.toBeNull()
    await act(async () => panelButton('Run processing')!.click())
    expect(document.querySelector('section[aria-label="Input B-Scan"]')).toBeNull()
    await finishRun(0, { ...runResult('sim.png'), mode: 'full' })
    expect(document.querySelector('section[aria-label="Input B-Scan"]')).toBeNull()
    expect(document.getElementById('viewer')).not.toBeNull()
    await act(async () => panelButton('Run processing')!.click())
    expect(runs).toHaveLength(2)
    expect(runs[1].req).toMatchObject({ sampleId: 'g', mode: 'full' })
  })
})

describe('metadata with an API 2.0 backend: εr / velocity, antenna offset, sample values', () => {
  beforeEach(async () => {
    apiVersion = '2.0.0'
    act(() => root.unmount())
    root = createRoot(host)
    await act(async () => root.render(<App />))
    for (let i = 0; i < 4; i++) await settle()
  })
  afterEach(() => {
    apiVersion = '1.1.1'
  })

  const pairButton = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Ground velocity from"] button')].find((b) => b.textContent === label)!
  const derived = (f: string) => document.querySelector(`output#m-${f}`)?.textContent
  async function setField(f: string, v: string) {
    const el = input(f)
    expect(el).not.toBeNull()
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  it('edits εr by default; the velocity is shown read-only, derived', async () => {
    await chooseSample('Utility')
    expect(pairButton('Permittivity εr').getAttribute('aria-pressed')).toBe('true')
    expect(input('eps_r')).not.toBeNull()
    expect(document.querySelector('input#m-velocity_m_ns')).toBeNull() // not editable
    expect(input('tx_rx_offset_m').placeholder).toBe('0 (from file if known)')
    expect(document.body.textContent).toContain('Typical: dry sand 3-5, moist soil 10-20, wet clay 15-40. Depth and circles scale with it.')
    await setField('eps_r', '9')
    expect(derived('velocity_m_ns')).toBe('0.100') // 0.299792458 / sqrt(9)
  })

  it('sends exactly one of εr and velocity: the selected one', async () => {
    await chooseSample('Utility')
    await setField('eps_r', '9')
    await act(async () => pairButton('Velocity').click())
    expect(document.querySelector('input#m-eps_r')).toBeNull()
    expect(derived('eps_r')).toBe('9.000') // nothing typed in velocity yet: εr's own value
    await setField('velocity_m_ns', '0.12')
    expect(derived('eps_r')).toBe('6.241') // (0.299792458 / 0.12)²
    await setField('tx_rx_offset_m', '0.5')

    await act(async () => panelButton('Run detection')!.click())
    expect(runs[0].req.metadata).toEqual({ velocity_m_ns: 0.12, tx_rx_offset_m: 0.5 }) // εr 9 is not sent
    await finishRun(0)

    await act(async () => pairButton('Permittivity εr').click())
    await setField('eps_r', '16')
    await act(async () => panelButton('Run detection')!.click())
    expect(Object.keys(runs[1].req.metadata).filter((k) => k === 'eps_r' || k === 'velocity_m_ns')).toEqual(['eps_r'])
    expect(runs[1].req.metadata).toMatchObject({ eps_r: 16 })
  })

  it('a selected sample shows its metadata with the badge "sample" and its note; unedited values are not sent', async () => {
    await chooseSample('Pipe')
    expect(input('frequency_mhz').value).toBe('900')
    expect(input('time_window_ns').value).toBe('12')
    expect(input('trace_spacing_m').value).toBe('0.002')
    expect(input('eps_r').value).toBe('6')
    expect(input('tx_rx_offset_m').value).toBe('')
    expect(['frequency_mhz', 'time_window_ns', 'trace_spacing_m', 'eps_r', 'tx_rx_offset_m'].map(badge)).toEqual([
      'sample',
      'sample',
      'sample',
      'sample',
      null,
    ])
    expect(document.querySelector('.sample-note')?.textContent).toBe('Dry sand, εr 6 assumed from the model')
    expect(derived('velocity_m_ns')).toBe(String((0.299792458 / Math.sqrt(6)).toFixed(3)))

    await setField('frequency_mhz', '800')
    expect(badge('frequency_mhz')).toBe('you')
    await act(async () => panelButton('Run processing')!.click())
    // the API uses the sample's own values; only the edit is sent
    expect(runs[0].req).toMatchObject({ sampleId: 'p', mode: 'full', metadata: { frequency_mhz: 800 } })
    expect(Object.keys(runs[0].req.metadata)).toEqual(['frequency_mhz'])
  })
})

describe('metadata with an API 1.1 backend', () => {
  it('shows neither εr nor the antenna offset, and velocity stays editable', async () => {
    await chooseSample('Utility')
    expect(input('velocity_m_ns')).not.toBeNull()
    expect(document.querySelector('#m-eps_r')).toBeNull()
    expect(document.querySelector('#m-tx_rx_offset_m')).toBeNull()
    expect(document.querySelector('[aria-label="Ground velocity from"]')).toBeNull()
  })
})

describe('stored sample results (API 2.1)', () => {
  const tab = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((t) => t.textContent === name)
  const stepOne = () => document.querySelector('section[aria-label="Input B-Scan"]')

  beforeEach(() => {
    sampleResultCalls.length = 0
  })

  async function showStored() {
    await chooseSample('Stored pipe')
    await settle()
    await settle()
  }

  it('Preprocessing shows no checklist under the tabs; the steps stay in the right panel', async () => {
    await showStored()
    await act(async () => tab('Preprocessing')!.click())
    expect(tab('Preprocessing')?.getAttribute('aria-selected')).toBe('true')
    expect(document.querySelector('#viewer [aria-label="Processing steps"]')).toBeNull()
    expect(document.querySelector('.central-view [aria-label="Processing steps"]')).toBeNull()
    expect(document.querySelector('aside [aria-label="Processing steps"]')).not.toBeNull()
  })

  it('the annotated PNG is the tab on screen', async () => {
    await showStored()
    const png = () => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Annotated PNG')!
    pngCalls.length = 0
    await act(async () => png().click())
    const depthBox = [...document.querySelectorAll<HTMLInputElement>('aside input[type="checkbox"]')].find((el) => el.parentElement?.textContent?.includes('Depth and migration'))!
    await act(async () => depthBox.click())
    expect(tab('Depth')).toBeUndefined()
    await act(async () => panelButton('Run detection')!.click())
    expect(runs).toHaveLength(0)
    await act(async () => tab('Depth')!.click())
    await act(async () => png().click())
    await act(async () => tab('Input')!.click())
    await act(async () => png().click())
    expect(pngCalls).toEqual([
      { stage: 'detections', detected: true, circles: false },
      { stage: 'depth', detected: true, circles: false },
      { stage: 'input', detected: true, circles: false },
    ])
  })

  it('the Pipe location table has CSV and Annotated PNG on desktop; the PNG is that tab', async () => {
    apiVersion = '2.1.0'
    act(() => root.unmount())
    root = createRoot(host)
    await act(async () => root.render(<App />))
    for (let i = 0; i < 4; i++) await settle()
    try {
      await showStored()
      const pipes = [...document.querySelectorAll<HTMLInputElement>('aside input[type="checkbox"]')].find((el) => el.parentElement?.textContent?.includes('Pipe estimation'))!
      await act(async () => pipes.click())
      expect(tab('Pipe location')).toBeUndefined()
      await act(async () => panelButton('Run detection')!.click())
      expect(runs).toHaveLength(0)
      await act(async () => tab('Pipe location')!.click())
      const section = document.querySelector('section[aria-label="Pipe location"]')
      expect(section).not.toBeNull()
      const button = (text: string) => [...section!.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text)
      expect(button('CSV')).toBeDefined()
      expect(button('Annotated PNG')).toBeDefined()

      pngCalls.length = 0
      await act(async () => button('Annotated PNG')!.click())
      expect(pngCalls).toEqual([{ stage: 'pipes', detected: true, circles: true }])

      // jsdom has no object URLs: catch the CSV blob instead
      const blobs: Blob[] = []
      const created = vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => (blobs.push(b as Blob), 'blob:csv'))
      URL.revokeObjectURL = () => {}
      await act(async () => button('CSV')!.click())
      created.mockRestore()
      expect(blobs).toHaveLength(1)
      expect(await blobs[0].text()).toContain(',circle_x_m,')
    } finally {
      apiVersion = '1.1.1'
    }
  })

  it('shows the stored result at once, with every tab and the table, and starts no run', async () => {
    await showStored()
    expect(sampleResultCalls).toEqual(['s'])
    expect(runs).toHaveLength(0)
    expect(stepOne()).toBeNull()
    expect(document.getElementById('viewer')).not.toBeNull()
    for (const name of ['Input', 'Preprocessing', 'Detections']) expect(tab(name)?.getAttribute('aria-disabled')).toBeNull()
    expect([...document.querySelectorAll('.stage-tabs [role="tab"]')].map((t) => t.textContent)).toEqual(['Input', 'Preprocessing', 'Detections'])
    const output = (name: string) =>
      [...document.querySelectorAll<HTMLInputElement>('aside input[type="checkbox"]')].find((el) => el.parentElement?.textContent?.includes(name))
    expect(output('Depth and migration')!.checked).toBe(false)
    expect(output('Pipe estimation')!.checked).toBe(false)
    expect(tab('Detections')?.getAttribute('aria-selected')).toBe('true')
    expect(document.querySelectorAll('main table tbody tr')).toHaveLength(2)
    // the setup panel shows the stored run's values and sources; nothing to run until something changes
    expect(input('frequency_mhz').value).toBe('400')
    expect(badge('frequency_mhz')).toBe('sample')
    expect(badge('time_window_ns')).toBe('file')
    expect(panelButton('Run processing')?.disabled).toBe(true)
    expect(panelButton('Run detection')?.disabled).toBe(true)
    expect(saved()).toEqual([legacy])
  })

  it('a changed value enables Run processing, then the normal two steps; the run is saved as "(edited)"', async () => {
    await showStored()
    await setFrequency('250')
    expect(panelButton('Run processing')?.disabled).toBe(false)
    await act(async () => panelButton('Run processing')!.click())
    expect(runs).toHaveLength(1)
    expect(runs[0].req).toMatchObject({ sampleId: 's', mode: 'full', metadata: { frequency_mhz: 250 } })
    await finishRun(0, { ...runResult('sim.png'), mode: 'full' })
    expect(tab('Preprocessing')?.getAttribute('aria-selected')).toBe('true')
    expect(panelButton('Run detection')?.disabled).toBe(false)
    await act(async () => panelButton('Run detection')!.click())
    expect(tab('Detections')?.getAttribute('aria-selected')).toBe('true')
    expect(saved().map((a) => a.name)).toContain('Stored pipe (gprMax) (edited)')
  })

  it('while the stored result loads, the viewer shows its loading state instead of step 1', async () => {
    await chooseSample('Slow store')
    expect(stepOne()).toBeNull()
    expect(document.getElementById('viewer')?.textContent).toContain('Loading the stored result…')
    expect(document.querySelector('main table')).toBeNull()
    expect(runs).toHaveLength(0)
  })

  it('falls back on a 404 (older API): the sample is selected as before, without an error', async () => {
    await chooseSample('Missing store')
    await settle()
    expect(sampleResultCalls).toEqual(['n'])
    expect(stepOne()).not.toBeNull()
    expect(document.getElementById('viewer')).toBeNull()
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(panelButton('Run processing')?.disabled).toBe(false)
    await act(async () => panelButton('Run processing')!.click())
    expect(runs[0].req).toMatchObject({ sampleId: 'n', mode: 'full' })
  })

  it('samples without a stored result are not fetched', async () => {
    await chooseSample('400 MHz')
    expect(sampleResultCalls).toEqual([])
    expect(stepOne()).not.toBeNull()
  })

  it('Ctrl + Enter: nothing over an unchanged stored result; after a change it runs processing', async () => {
    await showStored()
    await rerun()
    expect(runs).toHaveLength(0)
    await setFrequency('250')
    await rerun()
    expect(runs).toHaveLength(1)
    expect(runs[0].req).toMatchObject({ sampleId: 's', mode: 'full', metadata: { frequency_mhz: 250 } })
  })
})

describe('add catalog samples', () => {
  const opened: HTMLDialogElement[] = []

  async function remount() {
    act(() => root.unmount())
    root = createRoot(host)
    await act(async () => root.render(<App />))
    for (let i = 0; i < 4; i++) await settle()
  }

  const navNames = () =>
    [...document.querySelectorAll<HTMLButtonElement>('nav .proj.sample')].map((b) => b.querySelector('span')?.textContent ?? '')
  const homeNames = () => [...document.querySelectorAll<HTMLButtonElement>('main .sample-card')].map((b) => b.textContent ?? '')
  const samplesCount = () =>
    [...document.querySelectorAll('.sec-head')].find((h) => h.querySelector('.sec-title')?.textContent === 'Samples')?.querySelector('.sec-count')?.textContent
  const addButton = () => document.querySelector<HTMLButtonElement>('button[aria-label="Add samples"]')
  const openDialog = async () => {
    expect(addButton()).not.toBeNull()
    await act(async () => addButton()!.click())
  }

  beforeEach(async () => {
    includeCatalog = true
    opened.length = 0
    // jsdom has <dialog> without showModal() / close(): the attribute and the close event are enough here.
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
      opened.push(this)
    }
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
    await remount()
  })

  afterEach(() => {
    includeCatalog = false
  })

  it('hides + when the API lists no catalog samples', async () => {
    includeCatalog = false
    samplesRequests.length = 0
    await remount()
    expect(addButton()).toBeNull()
    expect(navNames().some((n) => n.includes('Catalog wall'))).toBe(false)
    // an API older than 2.1 answers 400 to ?include=catalog; plain /samples still lists the samples
    expect(samplesRequests).toEqual(['/samples?include=catalog', '/samples'])
    expect(navNames().some((n) => n.includes('Utility'))).toBe(true)
  })

  it('shows + with a 2.1 API, whose plain /samples lists only the featured samples', async () => {
    samplesRequests.length = 0
    await remount()
    // the catalog comes from ?include=catalog alone; plain /samples is not asked for
    expect(samplesRequests).toEqual(['/samples?include=catalog'])
    expect(addButton()).not.toBeNull()
  })

  it('adding one shows it after the featured samples, in the list and on Home, and counts it', async () => {
    const before = Number(samplesCount())
    expect(navNames().some((n) => n.includes('Catalog wall'))).toBe(false)
    expect(homeNames().some((n) => n.includes('Catalog wall'))).toBe(false)
    await openDialog()
    const dialog = opened.at(-1)!
    expect(dialog.querySelector('h2')?.textContent).toBe('Add samples')
    expect(dialog.textContent).toContain('Catalog wall (gprMax)')
    expect(dialog.textContent).toContain('Simulated · gprMax')
    expect(dialog.textContent).toContain('A wall in dry sand')
    expect(dialog.textContent).toContain('Warren et al. (2016)')
    expect(dialog.textContent).toContain('CC BY 4.0')
    const add = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Add')!
    await act(async () => add.click())
    expect(navNames().at(-1)).toContain('Catalog wall')
    expect(homeNames().at(-1)).toContain('Catalog wall')
    expect(Number(samplesCount())).toBe(before + 1)
    // featured samples have no remove; the added one does (nav and Home)
    expect(document.querySelector('button[aria-label="Remove Utility (Mendeley)"]')).toBeNull()
    expect(document.querySelectorAll('button[aria-label="Remove Catalog wall (gprMax)"]')).toHaveLength(2)
    // picking it shows the stored result and starts no run
    sampleResultCalls.length = 0
    await chooseSample('Catalog wall')
    await settle()
    expect(sampleResultCalls).toEqual(['c'])
    expect(runs).toHaveLength(0)
    expect(document.getElementById('viewer')).not.toBeNull()
    expect([...document.querySelectorAll('.stage-tabs [role="tab"]')].map((t) => t.textContent)).toEqual(['Input', 'Preprocessing', 'Detections'])
  })

  it('remove takes it out of the list and off Home', async () => {
    await openDialog()
    const add = [...opened.at(-1)!.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Add')!
    await act(async () => add.click())
    const remove = document.querySelector<HTMLButtonElement>('nav button[aria-label="Remove Catalog wall (gprMax)"]')!
    await act(async () => remove.click())
    expect(navNames().some((n) => n.includes('Catalog wall'))).toBe(false)
    expect(homeNames().some((n) => n.includes('Catalog wall'))).toBe(false)
  })

  it('an added sample is still listed after a reload', async () => {
    await openDialog()
    const add = [...opened.at(-1)!.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Add')!
    await act(async () => add.click())
    expect(JSON.parse(localStorage.getItem('gpradar-settings') ?? '{}').addedSamples).toEqual(['c'])
    await remount()
    expect(navNames().some((n) => n.includes('Catalog wall'))).toBe(true)
    expect(homeNames().some((n) => n.includes('Catalog wall'))).toBe(true)
  })

  it('the dialog is a modal (focus trap) and Escape closes it; empty once every catalog sample is added', async () => {
    await openDialog()
    const dialog = opened.at(-1)!
    expect(dialog.hasAttribute('open')).toBe(true)
    expect(opened.filter((d) => d.querySelector('h2')?.textContent === 'Add samples').length).toBeGreaterThan(0)
    const add = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Add')!
    await act(async () => add.click())
    expect(dialog.textContent).toContain('All available samples are already in your list.')
    await act(async () => {
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(dialog.hasAttribute('open')).toBe(false)
  })
})

describe('processing steps (API 2.0)', () => {
  const plain: Analysis = {
    id: 'plain',
    name: 'Plain scan',
    createdAt: 2,
    updatedAt: 2,
    pinned: false,
    archived: false,
    projectId: null,
    source: { kind: 'gprmax', label: 'plain.out', sampleId: null },
    mode: 'full',
    threshold: 0.25,
    result: runResult20('plain.out'),
  }
  const stepBox = (name: string) => document.querySelector<HTMLInputElement>(`aside [aria-label="Processing steps"] input[aria-label="${name}"]`)
  async function setSec(aria: string, value: string) {
    const el = document.querySelector<HTMLInputElement>(`aside input[aria-label="${aria}"]`)
    expect(el).not.toBeNull()
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
      el!.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  beforeEach(async () => {
    apiVersion = '2.0.0'
    db.analyses.set(plain.id, structuredClone(plain))
    act(() => root.unmount())
    root = createRoot(host)
    await act(async () => root.render(<App />))
    for (let i = 0; i < 4; i++) await settle()
  })
  afterEach(() => {
    apiVersion = '1.1.1'
  })

  it('sends no steps field when every step is ticked and gain is AGC', async () => {
    await chooseSample('400 MHz')
    await act(async () => panelButton('Run processing')!.click())
    expect(runs[0].req.sampleId).toBe('g')
    expect(runs[0].req.steps).toBeUndefined()
    expect(runs[0].req.gain_method).toBeUndefined()
    expect(runs[0].req.sec_attenuation_db_m).toBeUndefined()
  })

  it('a re-run sends only the steps that are still ticked', async () => {
    await chooseSample('400 MHz')
    await act(async () => stepBox('Dewow')!.click())
    await act(async () => stepBox('Background removal')!.click())
    await act(async () => panelButton('Run processing')!.click())
    expect(runs[0].req.steps).toEqual(['time_zero', 'bandpass', 'gain'])
    expect(runs[0].req.gain_method).toBeUndefined()
  })

  it('sends the SEC values only while SEC is selected and Gain is ticked', async () => {
    await chooseSample('400 MHz')
    await act(async () => panelButton('SEC')!.click())
    const panel = document.querySelector('aside.inputpanel')
    expect(panel?.textContent).not.toContain('trained on AGC-style images')
    await setSec('SEC attenuation in dB/m', '4')
    await act(async () => panelButton('Run processing')!.click())
    expect(runs[0].req.steps).toBeUndefined()
    expect(runs[0].req).toMatchObject({ gain_method: 'sec', sec_attenuation_db_m: 4, sec_max_gain_db: 60, sec_power: 1 })

    await finishRun(0, runResult20('sec.out'))
    await act(async () => stepBox('Gain')!.click())
    expect(panelButton('SEC')!.disabled).toBe(true)
    expect(panelButton('AGC')!.disabled).toBe(true)
    expect(document.querySelector<HTMLInputElement>('aside input[aria-label="SEC attenuation in dB/m"]')!.disabled).toBe(true)
    expect(document.querySelector<HTMLInputElement>('aside input[aria-label="SEC attenuation in dB/m"]')!.value).toBe('4')
    await act(async () => panelButton('Run processing')!.click())
    expect(runs[1].req.steps).toEqual(['time_zero', 'dewow', 'background', 'bandpass'])
    expect(runs[1].req.gain_method).toBeUndefined()
    expect(runs[1].req.sec_attenuation_db_m).toBeUndefined()
  })

  it('an old analysis without steps opens with every step ticked', async () => {
    const open = [...document.querySelectorAll<HTMLButtonElement>('button.proj-open')].find((b) => b.textContent?.includes('Plain scan'))
    expect(open).toBeDefined()
    await act(async () => open!.click())
    const ticked = [...document.querySelectorAll<HTMLInputElement>('aside [aria-label="Processing steps"] input[type="checkbox"]')]
    expect(ticked.map((b) => b.getAttribute('aria-label'))).toEqual(['Time zero', 'Dewow', 'Background removal', 'Band-pass', 'Gain'])
    expect(ticked.every((b) => b.checked && !b.disabled)).toBe(true)
  })

  it('after Run processing (Preprocessing tab) the steps are only in the right panel', async () => {
    await chooseSample('400 MHz')
    await act(async () => panelButton('Run processing')!.click())
    await finishRun(0, runResult20('sim.out'))
    expect(document.querySelector('#stage-tab-preprocessing')?.getAttribute('aria-selected')).toBe('true')
    const dewow = [...document.querySelectorAll<HTMLInputElement>('input[aria-label="Dewow"]')]
    expect(dewow).toHaveLength(1)
    expect(dewow[0].closest('aside')).not.toBeNull()
    await act(async () => dewow[0].click())
    expect(dewow[0].checked).toBe(false)
  })

  it('resets one changed setting at a time, and the icon goes once it matches the run', async () => {
    const icon = (name: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="Reset ${name} to the run's value"]`)
    await chooseSample('400 MHz')
    expect(icon('Frequency')).toBeNull()
    await act(async () => panelButton('Run processing')!.click())
    await finishRun(0, runResult20('sim.out'))

    await setFrequency('500')
    expect(icon('Frequency')).not.toBeNull()
    expect(icon('Time window')).toBeNull()
    await act(async () => stepBox('Dewow')!.click())
    expect(stepBox('Dewow')!.checked).toBe(false)
    expect(icon('Dewow')).toBeNull()
    await act(async () => icon('Frequency')!.click())
    expect(input('frequency_mhz').value).toBe('400')
    expect(icon('Frequency')).toBeNull()
    expect(stepBox('Dewow')!.checked).toBe(false)

    await act(async () => stepBox('Dewow')!.click())
    expect(stepBox('Dewow')!.checked).toBe(true)
    expect(icon('Dewow')).toBeNull()

    await act(async () => panelButton('SEC')!.click())
    await setSec('SEC attenuation in dB/m', '4')
    expect(icon('Attenuation')?.title).toBe('Back to the value used in this run (2)')
    expect(icon('Max gain')).toBeNull()
    expect(icon('Gain method')).toBeNull()
    expect(panelButton('Run processing')!.disabled).toBe(false)
    await act(async () => icon('Attenuation')!.click())
    expect(document.querySelector<HTMLInputElement>('aside input[aria-label="SEC attenuation in dB/m"]')!.value).toBe('2')
    expect(icon('Attenuation')).toBeNull()
    expect(document.querySelector('aside [aria-label="Gain method"] button[aria-pressed="true"]')?.textContent).toBe('SEC')
    await act(async () => panelButton('AGC')!.click())
    expect(document.querySelector('aside [aria-label="Gain method"] button[aria-pressed="true"]')?.textContent).toBe('AGC')
    expect(icon('Gain method')).toBeNull()

    const detector = [...document.querySelectorAll<HTMLButtonElement>('aside [aria-label="Processing mode"] button')].find((b) => b.textContent === 'Detector only')!
    await act(async () => detector.click())
    expect(icon('Processing mode')).toBeNull()
    expect(document.querySelector('aside [aria-label="Processing steps"]')).toBeNull()
    const panel = document.querySelector('aside.inputpanel')!
    expect(panel.textContent).toContain(
      'Only resizes and normalizes for the model. For already processed images. Use Full pipeline for raw files',
    )
    expect(panel.textContent).not.toContain('Raw data without preprocessing')
    expect(panelButton('Run detection')!.disabled).toBe(false)
    const full = [...document.querySelectorAll<HTMLButtonElement>('aside [aria-label="Processing mode"] button')].find((b) => b.textContent === 'Full pipeline')!
    await act(async () => full.click())
    expect(document.querySelector('aside [aria-label="Processing mode"] button[aria-pressed="true"]')?.textContent).toBe('Full pipeline')
    expect(document.querySelector('aside [aria-label="Processing steps"]')).not.toBeNull()
    expect(icon('Processing mode')).toBeNull()

    const depthBox = [...document.querySelectorAll<HTMLInputElement>('aside input[type="checkbox"]')].find((el) => el.parentElement?.textContent?.includes('Depth and migration'))!
    expect(depthBox.checked).toBe(false)
    expect(document.body.textContent).not.toContain('Migrate after detection')
    await act(async () => depthBox.click())
    expect(depthBox.checked).toBe(true)
    expect(icon('Depth and migration')).toBeNull()
    expect(document.querySelector('.stage-tabs [role="tab"]')?.parentElement?.textContent).not.toContain('Depth')
    expect(panelButton('Run processing')!.disabled).toBe(true)
    expect(panelButton('Run detection')!.disabled).toBe(false)
    await act(async () => depthBox.click())
    expect(depthBox.checked).toBe(false)
    expect(icon('Depth and migration')).toBeNull()
    expect(panelButton('Run processing')!.disabled).toBe(false)

    const eps = input('eps_r')
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(eps, '9')
      eps.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(icon('Ground velocity from')).not.toBeNull()
    expect(icon('Frequency')).toBeNull()
    const velocity = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Ground velocity from"] button')].find((b) => b.textContent === 'Velocity')!
    await act(async () => velocity.click())
    await act(async () => icon('Ground velocity from')!.click())
    expect(document.querySelector('[aria-label="Ground velocity from"] button[aria-pressed="true"]')?.textContent).toBe('Permittivity εr')
    expect(input('eps_r').value).toBe('8.99')
    expect(icon('Ground velocity from')).toBeNull()
    expect(document.querySelector('button[aria-label^="Reset "]')).toBeNull()
  })

  const outputBox = (name: string) =>
    [...document.querySelectorAll<HTMLInputElement>('aside input[type="checkbox"]')].find((el) => el.parentElement?.textContent?.includes(name))
  const tab = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((t) => t.textContent === name)

  it('puts Outputs after the metadata, both unticked, with no Migrate checkbox', async () => {
    await chooseSample('400 MHz')
    const panel = document.querySelector('aside.inputpanel')!
    expect(panel.textContent).not.toContain('Migrate after detection')
    expect(outputBox('Depth and migration')!.checked).toBe(false)
    expect(outputBox('Pipe estimation')!.checked).toBe(false)
    const meta = panel.querySelector('#meta-fields')!
    const title = [...panel.querySelectorAll('.sec-title')].find((el) => el.textContent === 'Outputs')!
    const info = [...panel.querySelectorAll('.sec-title')].find((el) => el.textContent === 'Run info')!
    expect(meta.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(title.compareDocumentPosition(info) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(title.closest('button')).toBeNull()
  })

  it('reveals tabs on Run, never on a tick, and never sends migrate=false', async () => {
    await chooseSample('Stored pipe')
    await settle()
    await settle()
    expect([...document.querySelectorAll('.stage-tabs [role="tab"]')].map((t) => t.textContent)).toEqual(['Input', 'Preprocessing', 'Detections'])
    await act(async () => outputBox('Depth and migration')!.click())
    expect(tab('Depth')).toBeUndefined()
    expect(tab('Migration')).toBeUndefined()
    expect(panelButton('Run detection')!.disabled).toBe(false)
    expect(panelButton('Run processing')!.disabled).toBe(true)
    await act(async () => panelButton('Run detection')!.click())
    expect(runs).toHaveLength(0)
    expect(tab('Depth')).toBeDefined()
    expect(tab('Migration')).toBeDefined()
    await act(async () => outputBox('Pipe estimation')!.click())
    expect(tab('Pipe location')).toBeUndefined()
    await act(async () => panelButton('Run detection')!.click())
    expect(runs).toHaveLength(0)
    expect(tab('Pipe location')).toBeDefined()
    await act(async () => outputBox('Depth and migration')!.click())
    expect(tab('Depth')).toBeUndefined()
    expect(tab('Migration')).toBeUndefined()
    expect(runs).toHaveLength(0)

    await chooseSample('400 MHz')
    await act(async () => panelButton('Run processing')!.click())
    expect(runs[0].req.migrate).toBeUndefined()
    const bare = runResult20('bare.out')
    bare.axes = { ...bare.axes, depth: null }
    bare.detections = bare.detections.map((d) => ({ ...d, circle: null }))
    await finishRun(0, bare)
    expect([...document.querySelectorAll('.stage-tabs [role="tab"]')].map((t) => t.textContent)).toEqual(['Input', 'Preprocessing', 'Detections'])
    await act(async () => outputBox('Depth and migration')!.click())
    expect(tab('Depth')).toBeUndefined()
    await act(async () => panelButton('Run detection')!.click())
    expect(runs).toHaveLength(2)
    expect(runs[1].req.migrate).toBe(true)
    expect(runs.every((r) => r.req.migrate !== false)).toBe(true)
  })

  it('a saved analysis reopens with the outputs a run revealed', async () => {
    const open = async (name: string) => {
      const button = [...document.querySelectorAll<HTMLButtonElement>('button.proj-open')].find((b) => b.textContent?.includes(name))!
      await act(async () => button.click())
    }
    await open('Plain scan')
    expect(outputBox('Depth and migration')!.checked).toBe(false)
    expect(outputBox('Pipe estimation')!.checked).toBe(false)
    expect(tab('Pipe location')).toBeUndefined()
    expect(tab('Depth')).toBeUndefined()
    await act(async () => outputBox('Pipe estimation')!.click())
    expect(tab('Pipe location')).toBeUndefined()
    expect(panelButton('Run detection')!.disabled).toBe(false)
    await act(async () => panelButton('Run detection')!.click())
    expect(runs).toHaveLength(0)
    expect(tab('Pipe location')).toBeDefined()
    expect(tab('Depth')).toBeUndefined()
    await settle()
    expect(saved().find((a) => a.id === 'plain')?.outputs).toEqual({ depth: false, pipes: true })
    act(() => root.unmount())
    root = createRoot(host)
    await act(async () => root.render(<App />))
    for (let i = 0; i < 4; i++) await settle()
    await open('Plain scan')
    expect(outputBox('Depth and migration')!.checked).toBe(false)
    expect(outputBox('Pipe estimation')!.checked).toBe(true)
    expect(tab('Pipe location')).toBeDefined()
    expect(tab('Depth')).toBeUndefined()
  })

  it('keeps the depth hint for an image in detector mode and sends no migration', async () => {
    await chooseSample('Utility')
    const panel = document.querySelector('aside.inputpanel')!
    expect(outputBox('Depth and migration')!.checked).toBe(false)
    expect(panel.textContent).toContain('Images are not migrated in detector mode: depth only')
    await act(async () => panelButton('Run detection')!.click())
    expect(runs[0].req.migrate).toBeUndefined()
    await finishRun(0, { ...runResult20('img.png'), mode: 'detector', input: { ...runResult20().input, kind: 'image', filename: 'img.png' } })
    expect(tab('Depth')).toBeUndefined()
    await act(async () => outputBox('Depth and migration')!.click())
    expect(tab('Depth')).toBeUndefined()
    await act(async () => panelButton('Run detection')!.click())
    expect(runs).toHaveLength(1)
    expect(runs[0].req.migrate).toBeUndefined()
    expect(tab('Depth')).toBeDefined()
  })

  it('pins Run detection to the bottom of the panel in both modes', async () => {
    await chooseSample('400 MHz')
    const panel = document.querySelector('aside.inputpanel') as HTMLElement
    const footer = () => panel.querySelector('.run-footer') as HTMLElement
    const detect = () => [...footer().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Run detection')!
    expect(panel.style.display).toBe('flex')
    expect(panel.style.flexDirection).toBe('column')
    expect(panel.style.minHeight).toBe('100%')
    expect(footer().style.marginTop).toBe('auto')
    expect(panel.lastElementChild).toBe(footer())
    expect([...footer().querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Run processing', 'Run detection'])
    const fullBottom = detect().getBoundingClientRect().bottom
    const detector = [...panel.querySelectorAll<HTMLButtonElement>('[aria-label="Processing mode"] button')].find((b) => b.textContent === 'Detector only')!
    await act(async () => detector.click())
    expect([...footer().querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Run detection'])
    expect(detect().getBoundingClientRect().bottom).toBe(fullBottom)
    expect(panel.lastElementChild).toBe(footer())
  })

  it('collapses Processing and Metadata with a chevron, and Processing starts open', async () => {
    await chooseSample('400 MHz')
    const panel = document.querySelector('aside.inputpanel')!
    const header = (title: string) => [...panel.querySelectorAll<HTMLButtonElement>('button.sec-toggle')].find((b) => b.textContent?.includes(title))!
    const processing = header('2 · Processing')
    const metadata = header('3 · Metadata')
    expect(processing.getAttribute('aria-expanded')).toBe('true')
    expect(processing.querySelector('.sec-chevron svg')).not.toBeNull()
    expect(processing.textContent).not.toContain('+')
    expect(processing.textContent).not.toContain('−')
    expect(metadata.textContent).not.toContain('+')
    expect(metadata.textContent).not.toContain('−')
    expect(panel.querySelector('[aria-label="Processing steps"]')).not.toBeNull()
    await act(async () => processing.click())
    expect(processing.getAttribute('aria-expanded')).toBe('false')
    expect(panel.querySelector('[aria-label="Processing mode"]')).toBeNull()
    expect(panel.querySelector('[aria-label="Processing steps"]')).toBeNull()
    expect(metadata.getAttribute('aria-expanded')).toBe('true')
    await act(async () => metadata.click())
    expect(metadata.getAttribute('aria-expanded')).toBe('false')
    expect(panel.querySelector('#meta-fields')).toBeNull()
    await act(async () => metadata.click())
    expect(panel.querySelector('#meta-fields')).not.toBeNull()
  })

  it('shows the unit beside the box, and a reset icon only on a changed number', async () => {
    await chooseSample('400 MHz')
    await act(async () => panelButton('Run processing')!.click())
    await finishRun(0, runResult20('sim.out'))
    const freq = input('frequency_mhz')
    expect(document.querySelector('label[for="m-frequency_mhz"]')!.textContent).not.toContain('(')
    expect(freq.getAttribute('aria-label')).toBe('Frequency in MHz')
    expect(freq.parentElement?.querySelector('.unit')?.textContent).toBe('MHz')
    expect(document.querySelector('label[for="m-tx_rx_offset_m"]')!.textContent).toContain('Tx-Rx offset')
    expect(document.querySelector('label[for="m-tx_rx_offset_m"]')!.textContent).not.toContain('(')
    expect(input('tx_rx_offset_m').parentElement?.querySelector('.unit')?.textContent).toBe('m')
    await act(async () => stepBox('Dewow')!.click())
    expect(document.querySelector('button[aria-label="Reset Dewow to the run\'s value"]')).toBeNull()
    expect(panelButton('Run processing')!.disabled).toBe(false)
    await setFrequency('500')
    expect(document.querySelector('button[aria-label="Reset Frequency to the run\'s value"]')).not.toBeNull()
    await act(async () => panelButton('SEC')!.click())
    const attenuation = document.querySelector<HTMLInputElement>('aside input[aria-label="SEC attenuation in dB/m"]')!
    expect(attenuation.parentElement?.querySelector('.unit')?.textContent).toBe('dB/m')
    expect(document.querySelector('aside .field')!.textContent).not.toMatch(/Attenuation \(/)
    for (const row of document.querySelectorAll('aside [data-step] .src')) expect(row.textContent).not.toBe('ran')
  })
})

describe('gain default per input and API version', () => {
  const pressed = () => document.querySelector('aside [aria-label="Gain method"] button[aria-pressed="true"]')?.textContent ?? null
  const fullButton = () => [...document.querySelectorAll<HTMLButtonElement>('aside [aria-label="Processing mode"] button')].find((b) => b.textContent === 'Full pipeline')!
  const openSaved = async (name: string) => {
    const open = [...document.querySelectorAll<HTMLButtonElement>('button.proj-open')].find((b) => b.textContent?.includes(name))
    expect(open).toBeDefined()
    await act(async () => open!.click())
  }
  const savedRaw = (id: string, name: string, steps?: Analysis['steps']): Analysis => ({
    id,
    name,
    createdAt: 3,
    updatedAt: 3,
    pinned: false,
    archived: false,
    projectId: null,
    source: { kind: 'gprmax', label: `${id}.out`, sampleId: null },
    mode: 'full',
    threshold: 0.25,
    ...(steps ? { steps } : {}),
    result: runResult20(`${id}.out`),
  })

  async function remount(version: string) {
    apiVersion = version
    act(() => root.unmount())
    root = createRoot(host)
    await act(async () => root.render(<App />))
    for (let i = 0; i < 4; i++) await settle()
  }
  beforeEach(() => {
    sampleResultCalls.length = 0
  })
  afterEach(() => {
    apiVersion = '1.1.1'
  })

  describe('API 2.2', () => {
    beforeEach(async () => {
      db.analyses.set('agc-run', savedRaw('agc-run', 'AGC run', { ...DEFAULT_STEP_CHOICE, enabled: [...DEFAULT_STEP_CHOICE.enabled], gain: 'agc' }))
      db.analyses.set('no-steps', savedRaw('no-steps', 'No steps run'))
      await remount('2.2.0')
    })

    it('a raw record starts with SEC, which is not sent with the default numbers', async () => {
      await chooseSample('400 MHz')
      expect(pressed()).toBe('SEC')
      await act(async () => panelButton('Run processing')!.click())
      expect(runs[0].req.sampleId).toBe('g')
      expect(runs[0].req.gain_method).toBeUndefined()
      expect(runs[0].req.steps).toBeUndefined()
      expect(runs[0].req.sec_attenuation_db_m).toBeUndefined()
    })

    it('AGC on a raw record sends gain_method=agc and no SEC numbers', async () => {
      await chooseSample('400 MHz')
      await act(async () => panelButton('AGC')!.click())
      expect(pressed()).toBe('AGC')
      await act(async () => panelButton('Run processing')!.click())
      expect(runs[0].req.gain_method).toBe('agc')
      expect(runs[0].req.sec_attenuation_db_m).toBeUndefined()
    })

    it('SEC with a number of your own on a raw record sends SEC and its numbers', async () => {
      await chooseSample('400 MHz')
      const el = document.querySelector<HTMLInputElement>('aside input[aria-label="SEC max gain in dB"]')!
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, '40')
        el.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await act(async () => panelButton('Run processing')!.click())
      expect(runs[0].req).toMatchObject({ gain_method: 'sec', sec_attenuation_db_m: 2, sec_max_gain_db: 40, sec_power: 1 })
    })

    it('an image starts with AGC (nothing sent); SEC on an image sends SEC and its numbers', async () => {
      await chooseSample('Utility')
      expect(document.querySelector('aside.inputpanel [aria-label="Processing steps"]')).toBeNull()
      await act(async () => fullButton().click())
      expect(pressed()).toBe('AGC')
      await act(async () => panelButton('Run processing')!.click())
      expect(runs[0].req.mode).toBe('full')
      expect(runs[0].req.gain_method).toBeUndefined()
      await finishRun(0, runResult20('utility.png'))

      await act(async () => panelButton('SEC')!.click())
      await act(async () => panelButton('Run processing')!.click())
      expect(runs[1].req).toMatchObject({ gain_method: 'sec', sec_attenuation_db_m: 2, sec_max_gain_db: 60, sec_power: 1 })
    })

    it('a picked sample starts with its own default, whatever was chosen before', async () => {
      await chooseSample('400 MHz')
      await act(async () => panelButton('AGC')!.click())
      await chooseSample('Utility')
      await act(async () => fullButton().click())
      expect(pressed()).toBe('AGC')
      await act(async () => panelButton('SEC')!.click())
      await chooseSample('400 MHz')
      expect(pressed()).toBe('SEC')
    })

    it('a featured raw sample shows its stored result with SEC, and the unchanged setup does not run again', async () => {
      await chooseSample('Stored pipe')
      await settle()
      await settle()
      expect(sampleResultCalls).toEqual(['s'])
      expect(runs).toHaveLength(0)
      expect(pressed()).toBe('SEC')
      // The default setup is the stored one: Run waits for a change, and no reset icon is offered.
      expect(panelButton('Run processing')!.disabled).toBe(true)
      expect(document.querySelector('button[aria-label^="Reset "]')).toBeNull()
      // AGC is a change, so Run is offered. The gain toggle has no reset icon; SEC puts the stored choice back.
      await act(async () => panelButton('AGC')!.click())
      expect(panelButton('Run processing')!.disabled).toBe(false)
      expect(document.querySelector('button[aria-label="Reset Gain method to the run\'s value"]')).toBeNull()
      await act(async () => panelButton('SEC')!.click())
      expect(pressed()).toBe('SEC')
      expect(panelButton('Run processing')!.disabled).toBe(true)
      expect(document.querySelector('button[aria-label^="Reset "]')).toBeNull()
    })

    it('a saved analysis keeps the gain it ran with; one saved without steps gets the default', async () => {
      await openSaved('AGC run')
      expect(pressed()).toBe('AGC')
      expect(document.querySelector('button[aria-label^="Reset "]')).toBeNull()
      await openSaved('No steps run')
      expect(pressed()).toBe('SEC')
      expect(document.querySelector('button[aria-label^="Reset "]')).toBeNull()
    })
  })

  describe('API 2.1 (AGC is the default everywhere)', () => {
    beforeEach(async () => {
      await remount('2.1.0')
    })

    it('a raw record starts with AGC (nothing sent); SEC sends gain_method=sec with its numbers', async () => {
      await chooseSample('400 MHz')
      expect(pressed()).toBe('AGC')
      await act(async () => panelButton('Run processing')!.click())
      expect(runs[0].req.gain_method).toBeUndefined()
      await finishRun(0, runResult20('sim.out'))

      await act(async () => panelButton('SEC')!.click())
      await act(async () => panelButton('Run processing')!.click())
      expect(runs[1].req).toMatchObject({ gain_method: 'sec', sec_attenuation_db_m: 2, sec_max_gain_db: 60, sec_power: 1 })
    })

    it('a stored raw sample shows AGC', async () => {
      await chooseSample('Stored pipe')
      await settle()
      await settle()
      expect(pressed()).toBe('AGC')
      expect(panelButton('Run processing')!.disabled).toBe(true)
    })
  })
})

describe('Run buttons pinned to the bottom of the right panel', () => {
  const panel = () => document.querySelector<HTMLElement>('aside.inputpanel')!

  it('are the last element of the panel, and stay the only buttons in the footer after a change', async () => {
    await chooseSample('400 MHz')
    const last = panel().lastElementChild!
    expect(last.classList.contains('run-footer')).toBe(true)
    expect([...last.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Run processing', 'Run detection'])
    // Run info comes before the buttons now.
    expect(last.previousElementSibling?.textContent).toContain('Run info')

    await act(async () => panelButton('Run processing')!.click())
    await finishRun(0, runResult('sim.out'))
    await setFrequency('500')
    expect([...panel().lastElementChild!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Run processing', 'Run detection'])
    expect(document.querySelector('button[aria-label="Reset Frequency to the run\'s value"]')).not.toBeNull()
  })

  it('are the last element of the panel in Detector only', async () => {
    await chooseSample('Utility')
    const last = panel().lastElementChild!
    expect(last.classList.contains('run-footer')).toBe(true)
    expect([...last.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Run detection'])
  })
})

describe('full screen: only the central view', () => {
  let fsElement: Element | null = null
  /** The elements full screen was asked for (the mock's `this`). */
  const targets: Element[] = []
  const request = vi.fn(function (this: Element) {
    targets.push(this)
    fsElement = targets[targets.length - 1]
    document.dispatchEvent(new Event('fullscreenchange'))
    return Promise.resolve()
  })
  const pageRequest = vi.fn(() => Promise.resolve())
  const exit = vi.fn(() => {
    fsElement = null
    document.dispatchEvent(new Event('fullscreenchange'))
    return Promise.resolve()
  })

  beforeEach(async () => {
    fsElement = null
    targets.length = 0
    request.mockClear()
    pageRequest.mockClear()
    exit.mockClear()
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fsElement })
    HTMLElement.prototype.requestFullscreen = request
    document.documentElement.requestFullscreen = pageRequest
    document.exitFullscreen = exit
    act(() => root.unmount())
    root = createRoot(host)
    await act(async () => root.render(<App />))
    for (let i = 0; i < 4; i++) await settle()
  })

  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).requestFullscreen
    delete (document.documentElement as Partial<HTMLElement>).requestFullscreen
    delete (document as unknown as Record<string, unknown>).fullscreenEnabled
    delete (document as unknown as Record<string, unknown>).fullscreenElement
  })

  const button = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  /** What the panels look like: side menu shown or hidden, setup panel shown or hidden. */
  const panels = () => ({ left: !!button('Hide side menu'), leftShow: !!button('Show side menu'), right: !!button('Hide setup panel') })
  const showResult = async () => {
    await chooseSample('Stored pipe')
    await settle()
    await settle()
  }

  it('has no Full screen button until a view is on screen', async () => {
    expect(button('Full screen')).toBeNull()
    await showResult()
    expect(button('Full screen')).not.toBeNull()
  })

  it('asks for full screen on the central view, not the whole page; the exit button restores the panels', async () => {
    await showResult()
    // hide the side menu first: it must come back hidden, the setup panel shown
    await act(async () => button('Hide side menu')!.click())
    const before = panels()
    expect(before).toEqual({ left: false, leftShow: true, right: true })

    const depthOn = [...document.querySelectorAll<HTMLInputElement>('aside input[type="checkbox"]')].find((el) => el.parentElement?.textContent?.includes('Depth and migration'))!
    await act(async () => depthOn.click())
    await act(async () => panelButton('Run detection')!.click())
    await act(async () => button('Full screen')!.click())
    expect(request).toHaveBeenCalledOnce()
    const target = targets[0] as HTMLElement
    expect(target.classList.contains('central-view')).toBe(true)
    expect(target.querySelector('[role="tablist"]')).not.toBeNull()
    expect(target.querySelector('#viewer')).not.toBeNull()
    expect(target.querySelector('aside, nav, header')).toBeNull()
    expect(pageRequest).not.toHaveBeenCalled()

    const exitButton = target.querySelector<HTMLButtonElement>('button[aria-label="Exit full screen"]')
    expect(exitButton).not.toBeNull()
    // the stage tabs still work inside
    await act(async () => [...target.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((t) => t.textContent === 'Depth')!.click())
    expect(target.querySelector('#stage-tab-depth')?.getAttribute('aria-selected')).toBe('true')

    await act(async () => exitButton!.click())
    expect(exit).toHaveBeenCalledOnce()
    expect(button('Exit full screen')).toBeNull()
    expect(panels()).toEqual(before)
  })

  it('Esc (the browser leaves full screen: fullscreenchange) restores the layout too, and fires a resize', async () => {
    await showResult()
    const before = panels()
    await act(async () => button('Full screen')!.click())
    expect(button('Exit full screen')).not.toBeNull()
    const resized = vi.fn()
    window.addEventListener('resize', resized)
    await act(async () => {
      fsElement = null
      document.dispatchEvent(new Event('fullscreenchange'))
    })
    window.removeEventListener('resize', resized)
    expect(resized).toHaveBeenCalled()
    expect(button('Exit full screen')).toBeNull()
    expect(panels()).toEqual(before)
  })
})

describe('run notes at the end of the results', () => {
  const tab = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((t) => t.textContent === name)
  const NOTES = [
    'time_window_ns: the value sent (40) replaced the file\'s (47.1)',
    'Depth uses a constant velocity and is approximate.',
    'Migration assumes one constant velocity and zero Tx-Rx offset.',
    // the old SEC sentence: never shown, even when the API still sends it
    'The detector was trained on AGC-style images; SEC was validated on few scenes.',
  ]
  const notes = () => document.querySelector<HTMLElement>('.result-notes')
  /** True when `b` comes after `a` in the page. */
  const after = (a: Element | null, b: Element | null) => !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  afterEach(() => {
    apiVersion = '1.1.1'
  })

  it('come after the detections table, not in the banner above the viewer, without the SEC sentence', async () => {
    await pickSample()
    await finishRun(0, { ...runResult('utility.png'), warnings: NOTES })
    const table = document.querySelector('section[aria-label="Detections"]')
    expect(table).not.toBeNull()
    expect(notes()?.getAttribute('role')).toBe('status')
    expect(after(table, notes())).toBe(true)
    expect(after(document.getElementById('viewer'), notes())).toBe(true)
    expect([...notes()!.querySelectorAll('li')].map((li) => li.textContent)).toEqual(NOTES.slice(0, 3))
    // nothing of the notes above the viewer
    expect(document.querySelectorAll('main li')).toHaveLength(3)
    expect(document.body.textContent).not.toContain('AGC-style')
  })

  it('come right under the viewer after Run processing (no table yet), then after the pipe table on Pipe location', async () => {
    apiVersion = '2.0.0'
    act(() => root.unmount())
    root = createRoot(host)
    await act(async () => root.render(<App />))
    for (let i = 0; i < 4; i++) await settle()

    await chooseSample('400 MHz')
    await act(async () => panelButton('Run processing')!.click())
    await finishRun(0, { ...runResult20('sim.out'), warnings: NOTES })
    expect(document.querySelector('main table')).toBeNull()
    const central = document.querySelector('.central-view')
    expect(central?.nextElementSibling).toBe(notes())

    const pipesBox = [...document.querySelectorAll<HTMLInputElement>('aside input[type="checkbox"]')].find((el) => el.parentElement?.textContent?.includes('Pipe estimation'))!
    await act(async () => pipesBox.click())
    await act(async () => panelButton('Run detection')!.click())
    await act(async () => tab('Pipe location')!.click())
    const pipes = document.querySelector('section[aria-label="Pipe location"]')
    expect(pipes).not.toBeNull()
    expect(pipes?.nextElementSibling).toBe(notes())
  })

  it('a notice that needs attention stays at the top, before the viewer and the notes', async () => {
    await pickSample()
    await finishRun(0, { ...runResult('utility.png'), warnings: NOTES })
    // the PNG export fails in jsdom (no canvas): its notice is an alert in the top banner
    const png = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Annotated PNG')!
    await act(async () => png.click())
    await settle()
    const alert = [...document.querySelectorAll('main [role="alert"]')].find((a) => a.textContent?.includes('annotated PNG'))
    expect(alert).toBeDefined()
    expect(after(alert!, document.getElementById('viewer'))).toBe(true)
    expect(after(alert!, notes())).toBe(true)
  })
})

describe('Home: the right panel toggle', () => {
  const toggle = (label: 'Hide setup panel' | 'Show setup panel') => document.querySelector<HTMLButtonElement>(`header button[aria-label="${label}"]`)
  const homePanel = () => document.querySelector('aside[aria-label="About GPRadar"]')
  const setupPanel = () => document.querySelector('aside[aria-label="Processing and metadata"]')
  /** The intro and the steps, in the main column (not in the panel). */
  const infoInMain = () => !!document.querySelector('main .home-intro') && !!document.querySelector('main ol.steps')

  it('is on Home (desktop); hiding the panel moves the intro and steps into the main column, showing it moves them back', async () => {
    expect(homePanel()).not.toBeNull()
    expect(homePanel()?.querySelector('.home-intro')).not.toBeNull()
    expect(infoInMain()).toBe(false)

    await act(async () => toggle('Hide setup panel')!.click())
    expect(homePanel()).toBeNull()
    expect(infoInMain()).toBe(true)

    await act(async () => toggle('Show setup panel')!.click())
    expect(homePanel()).not.toBeNull()
    expect(infoInMain()).toBe(false)
  })

  it('the choice carries over to an analysis and back to Home', async () => {
    await act(async () => toggle('Hide setup panel')!.click())
    await chooseSample('Utility')
    expect(setupPanel()).toBeNull()
    expect(toggle('Show setup panel')).not.toBeNull()

    await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="GPRadar home"]')!.click())
    expect(document.querySelector('main .sample-card')).not.toBeNull() // back on Home
    expect(homePanel()).toBeNull()
    expect(infoInMain()).toBe(true)

    await act(async () => toggle('Show setup panel')!.click())
    expect(homePanel()).not.toBeNull()
    await chooseSample('Utility')
    expect(setupPanel()).not.toBeNull()
  })
})
