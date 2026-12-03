// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Sample } from '../lib/types'
import { LeftNav } from './LeftNav'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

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

function render(variant: 'column' | 'drawer', counts = { projects: 0, analyses: 0 }, onAddSamples?: () => void, samples: Sample[] = []) {
  const onNewAnalysis = vi.fn()
  const onNewProject = vi.fn()
  act(() =>
    root.render(
      <LeftNav
        variant={variant}
        width={260}
        samples={{ status: 'ok', samples }}
        activeSampleId={null}
        onPickSample={() => {}}
        onNewAnalysis={onNewAnalysis}
        onNewProject={onNewProject}
        onAddSamples={onAddSamples}
        onHide={() => {}}
        onSignIn={() => {}}
        onSettings={() => {}}
        showSamples
        projectsNav={null}
        analysesNav={null}
        projectCount={counts.projects}
        analysisCount={counts.analyses}
        onHome={() => {}}
      />,
    ),
  )
  return { onNewAnalysis, onNewProject }
}

/** The heading row (.sec-head) of a side-menu section, found by its title. */
const sectionHead = (title: string) =>
  [...host.querySelectorAll('.sec-head')].find((h) => h.querySelector('.sec-title')?.textContent === title) ?? null

describe('LeftNav section actions', () => {
  it.each(['column', 'drawer'] as const)('the Analyses heading has a "New analysis" button (%s)', (variant) => {
    const { onNewAnalysis, onNewProject } = render(variant)
    const button = sectionHead('Analyses')?.querySelector<HTMLButtonElement>('button.sec-action')
    expect(button).toBeTruthy()
    expect(button!.getAttribute('aria-label')).toBe('New analysis')
    expect(button!.title).toBe('New analysis')
    expect(button!.type).toBe('button')
    act(() => button!.click())
    expect(onNewAnalysis).toHaveBeenCalledTimes(1)
    expect(onNewProject).not.toHaveBeenCalled()
  })

  it('looks like the Projects action (same class and icon)', () => {
    render('column')
    const projects = sectionHead('Projects')!.querySelector('button.sec-action')!
    const analyses = sectionHead('Analyses')!.querySelector('button.sec-action')!
    expect(analyses.className).toBe(projects.className)
    expect(analyses.innerHTML).toBe(projects.innerHTML)
  })

  it('has no Samples + unless catalog samples are offered', () => {
    render('column')
    expect(sectionHead('Samples')?.querySelector('button.sec-action')).toBeNull()
  })

  it('the Samples + matches Projects (Add samples)', () => {
    const onAddSamples = vi.fn()
    render('column', { projects: 0, analyses: 0 }, onAddSamples)
    const samples = sectionHead('Samples')!.querySelector<HTMLButtonElement>('button.sec-action')!
    const projects = sectionHead('Projects')!.querySelector('button.sec-action')!
    expect(samples.getAttribute('aria-label')).toBe('Add samples')
    expect(samples.title).toBe('Add samples')
    expect(samples.className).toBe(projects.className)
    expect(samples.innerHTML).toBe(projects.innerHTML)
    act(() => samples.click())
    expect(onAddSamples).toHaveBeenCalledTimes(1)
  })
})

describe('section counters', () => {
  const counts = () => [...host.querySelectorAll('.sec-count')].map((c) => c.textContent)

  it('shows the number of projects and analyses', () => {
    render('column', { projects: 2, analyses: 5 })
    expect(counts()).toEqual(['2', '5'])
  })

  it('hides a counter when it is 0 (samples included)', () => {
    render('column', { projects: 0, analyses: 3 })
    expect(counts()).toEqual(['3'])
  })
})

describe('LeftNav sample icons', () => {
  const sample = (id: string, kind: Sample['kind']): Sample => ({ id, name: id, kind, default_mode: 'full', citation: '', description: '' })

  it('draws the dashed (simulated) icon only for gprMax samples', () => {
    render('column', undefined, undefined, [sample('img', 'image'), sample('sim', 'gprmax'), sample('usgs', 'field')])
    const dashed = [...host.querySelectorAll('nav .proj.sample')].map((b) => [b.getAttribute('aria-describedby'), !!b.querySelector('svg [stroke-dasharray]')])
    expect(dashed).toEqual([
      ['cite-img', false],
      ['cite-sim', true],
      ['cite-usgs', false],
    ])
  })
})
