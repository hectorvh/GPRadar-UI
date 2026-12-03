// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Health } from '../lib/types'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

/** The api_version the mocked /health answers with; null: the request stays pending (waking). */
let apiVersion: string | null = null
vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  getHealth: (): Promise<Health> =>
    apiVersion == null
      ? new Promise(() => {})
      : Promise.resolve({ status: 'ok', api_version: apiVersion, model: { repo: 'r', file: 'f', revision: 'abc', sha256: 's' } }),
}))

const { useBackend } = await import('./useBackend')

let host: HTMLDivElement
let root: Root

/** Writes what the hook returns into the page, for the test to read. */
function Probe() {
  const b = useBackend()
  return <output>{JSON.stringify({ status: b.status, supportsCircles: b.supportsCircles, apiVersion: b.health?.api_version ?? null })}</output>
}
const seen = () => JSON.parse(host.querySelector('output')?.textContent ?? 'null')

beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function render() {
  await act(async () => root.render(<Probe />))
  await act(async () => {})
}

describe('useBackend supportsCircles', () => {
  it('is true for an API 2.0 backend', async () => {
    apiVersion = '2.0.0'
    await render()
    expect(seen()).toEqual({ status: 'ok', supportsCircles: true, apiVersion: '2.0.0' })
  })

  it('is false for an API 1.1 backend', async () => {
    apiVersion = '1.1.1'
    await render()
    expect(seen()).toEqual({ status: 'ok', supportsCircles: false, apiVersion: '1.1.1' })
  })

  it('is false while the backend is still waking', async () => {
    apiVersion = null
    await render()
    expect(seen()).toEqual({ status: 'waking', supportsCircles: false, apiVersion: null })
  })
})
