// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

function render(variant: 'column' | 'drawer') {
  const onNewAnalysis = vi.fn()
  const onNewProject = vi.fn()
  act(() =>
    root.render(
      <LeftNav
        variant={variant}
        width={260}
        samples={{ status: 'ok', samples: [] }}
        activeSampleId={null}
        onPickSample={() => {}}
        onNewAnalysis={onNewAnalysis}
        onNewProject={onNewProject}
        onHide={() => {}}
        onSignIn={() => {}}
        onSettings={() => {}}
        showSamples
        projectsNav={null}
        analysesNav={null}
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
})
