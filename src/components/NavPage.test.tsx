// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SamplesState } from '../hooks/useBackend'
import type { Sample } from '../lib/types'
import { LeftNav, type NavSectionId, type NavSectionsProps } from './LeftNav'
import { NavPage } from './NavPage'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  localStorage.clear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const sample = (id: string, name: string, featured = true): Sample => ({
  id,
  name,
  kind: 'gprmax',
  default_mode: 'full',
  citation: 'Warren et al. (2016)',
  description: name,
  featured,
})

function props(samples: SamplesState, extra: Partial<NavSectionsProps> = {}): NavSectionsProps {
  return {
    samples,
    activeSampleId: null,
    onPickSample: vi.fn(),
    onNewAnalysis: vi.fn(),
    onNewProject: vi.fn(),
    projectsNav: <p>projects list</p>,
    analysesNav: <p>analyses list</p>,
    projectCount: 2,
    analysisCount: 0,
    ...extra,
  }
}
const renderPage = (page: NavSectionId, p: NavSectionsProps) => act(() => root.render(<NavPage page={page} {...p} />))

describe('NavPage (phones)', () => {
  it('Samples: the title as heading, the counter, + Add samples, the list; a tap picks the sample', () => {
    const p = props({ status: 'ok', samples: [sample('a', 'Alpha'), sample('b', 'Beta', false)] }, { onAddSamples: vi.fn(), onRemoveAdded: vi.fn() })
    renderPage('samples', p)
    expect(host.querySelector('h2')?.textContent).toBe('Samples')
    expect(host.querySelector('.sec-count')?.textContent).toBe('2')
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Add samples"]')!.click())
    expect(p.onAddSamples).toHaveBeenCalledOnce()
    act(() => host.querySelector<HTMLButtonElement>('.proj.sample')!.click())
    expect(p.onPickSample).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
    // an added catalog sample can be removed, as in the menu
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Remove Beta"]')!.click())
    expect(p.onRemoveAdded).toHaveBeenCalledWith('b')
  })

  it('Samples: search when the list is long, as in the menu', () => {
    const many = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map((n, i) => sample(String(i), n))
    renderPage('samples', props({ status: 'ok', samples: many }))
    const search = host.querySelector<HTMLInputElement>('input[type="search"]')!
    expect(search).not.toBeNull()
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'thr')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect([...host.querySelectorAll('.proj.sample')].map((b) => b.textContent)).toEqual(['ThreeSimulated · gprMax'])
  })

  it('shows the same error text as the menu', () => {
    const p = props({ status: 'error' })
    renderPage('samples', p)
    const pageText = host.textContent
    act(() => root.render(<LeftNav samples={p.samples} activeSampleId={null} onPickSample={() => {}} onNewAnalysis={() => {}} onNewProject={() => {}} onHide={() => {}} onSignIn={() => {}} onSettings={() => {}} showSamples projectsNav={null} analysesNav={null} projectCount={0} analysisCount={0} onHome={() => {}} />))
    expect(pageText).toContain('Samples are unavailable right now')
    expect(host.textContent).toContain('Samples are unavailable right now')
  })

  it('Projects and Analyses: the list App builds, with New project / New analysis', () => {
    const p = props({ status: 'ok', samples: [] })
    renderPage('projects', p)
    expect(host.querySelector('h2')?.textContent).toBe('Projects')
    expect(host.textContent).toContain('projects list')
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="New project"]')!.click())
    expect(p.onNewProject).toHaveBeenCalledOnce()

    renderPage('analyses', p)
    expect(host.querySelector('h2')?.textContent).toBe('Analyses')
    expect(host.querySelector('.sec-count')).toBeNull() // no counter at 0
    expect(host.textContent).toContain('analyses list')
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="New analysis"]')!.click())
    expect(p.onNewAnalysis).toHaveBeenCalledOnce()
  })
})
