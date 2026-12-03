// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Sample } from './lib/types'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const SAMPLES: Sample[] = [
  { id: 'u', name: 'Utility (Mendeley)', kind: 'image', default_mode: 'detector', citation: 'Mojahid et al. (2025)', description: 'Real scan' },
]

let host: HTMLDivElement | null = null
let root: Root | null = null

afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  vi.doUnmock('./lib/mphil')
  vi.resetModules()
})

/** The App with SHOW_MPHIL_BANNER set to `flag` (a build-time constant, so the module is mocked). */
async function renderApp(flag: boolean) {
  vi.resetModules()
  vi.doMock('./lib/store', () => ({ getAll: async () => [], put: async () => {}, remove: async () => {} }))
  vi.doMock('./lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('./lib/api')>()),
    getHealth: async () => ({ status: 'ok', api_version: '1.1.1', model: { repo: 'r', file: 'f', revision: 'abc', sha256: 's' } }),
    getSamples: async () => SAMPLES,
  }))
  vi.doMock('./lib/mphil', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/mphil')>()), SHOW_MPHIL_BANNER: flag }))
  const { default: App } = await import('./App')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(<App />))
  for (let i = 0; i < 4; i++) await act(async () => {})
}

const banners = () => document.querySelectorAll('.proto-banner').length
const navButton = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('nav button')].find((b) => b.textContent === name || b.getAttribute('aria-label') === name)

/** Home, then a new analysis, then a new project: the banner count on each screen. */
async function bannersPerScreen() {
  const counts: Record<string, number> = { home: banners() }
  await act(async () => [...document.querySelectorAll<HTMLButtonElement>('nav .btn')].find((b) => b.textContent === 'New analysis')!.click())
  expect(document.querySelector('section[aria-label="Input B-Scan"]')).not.toBeNull() // the analysis screen
  counts.analysis = banners()
  await act(async () => navButton('New project')!.click())
  expect(document.querySelector('.project-view')).not.toBeNull() // the project window
  counts.project = banners()
  return counts
}

describe('MPhil banner flag', () => {
  it('with SHOW_MPHIL_BANNER false there is no banner on any screen', async () => {
    await renderApp(false)
    expect(await bannersPerScreen()).toEqual({ home: 0, analysis: 0, project: 0 })
  })

  it('with SHOW_MPHIL_BANNER true each screen has one', async () => {
    await renderApp(true)
    expect(await bannersPerScreen()).toEqual({ home: 1, analysis: 1, project: 1 })
  })
})
