// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Breakpoint } from '../lib/breakpoints'
import { TopBar } from './TopBar'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

function render(layout: Breakpoint, bare = false) {
  const noop = () => {}
  act(() =>
    root.render(
      <TopBar
        layout={layout}
        title="New analysis"
        bare={bare}
        customTitle={false}
        onRename={noop}
        renaming={false}
        onRenamingChange={noop}
        onProjectMenu={null}
        projectMenuOpen={false}
        onInfo={noop}
        kindLabel="No input"
        theme="light"
        onToggleTheme={noop}
        leftOpen
        rightOpen
        rightAvailable
        onToggleLeft={noop}
        onToggleRight={noop}
        onOpenDrawer={noop}
      />,
    ),
  )
}

const labels = () => [...host.querySelectorAll('header button')].map((b) => b.getAttribute('aria-label'))

function fullscreenApi(enabled: boolean) {
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: enabled })
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
  const request = vi.fn(() => Promise.resolve())
  document.documentElement.requestFullscreen = request
  return request
}

describe('TopBar controls', () => {
  it('desktop: About, the theme switch, then Full screen, then the panel toggle', () => {
    fullscreenApi(true)
    render('desktop')
    const l = labels()
    expect(l.indexOf('Dark mode')).toBeGreaterThan(l.indexOf('About GPRadar'))
    expect(l.indexOf('Full screen')).toBe(l.indexOf('Dark mode') + 1)
    expect(l.indexOf('Hide setup panel')).toBe(l.indexOf('Full screen') + 1)
  })

  it('Home keeps About and the theme switch in the top bar, without a title', () => {
    fullscreenApi(true)
    render('desktop', true)
    expect(labels()).toEqual(expect.arrayContaining(['About GPRadar', 'Dark mode', 'Full screen']))
    expect(host.querySelector('h1')?.className).toBe('sr')
  })

  it('Full screen asks the browser for full screen on the whole page', () => {
    const request = fullscreenApi(true)
    render('desktop')
    const button = [...host.querySelectorAll<HTMLButtonElement>('header button')].find((b) => b.getAttribute('aria-label') === 'Full screen')!
    act(() => button.click())
    expect(request).toHaveBeenCalledOnce()
  })

  it('no Full screen button where the browser has no Fullscreen API (e.g. iPhone Safari)', () => {
    fullscreenApi(false)
    render('phone')
    expect(labels()).not.toContain('Full screen')
  })
})
