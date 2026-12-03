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

function render(layout: Breakpoint, bare = false, onFullscreen: (() => void) | null = () => {}, onSettings?: () => void) {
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
        onSettings={onSettings}
        onFullscreen={onFullscreen}
      />,
    ),
  )
}

const labels = () => [...host.querySelectorAll('header button')].map((b) => b.getAttribute('aria-label'))

describe('TopBar controls', () => {
  it('desktop: About, the theme switch, then Full screen, then the panel toggle', () => {
    render('desktop')
    const l = labels()
    expect(l.indexOf('Dark mode')).toBeGreaterThan(l.indexOf('About GPRadar'))
    expect(l.indexOf('Full screen')).toBe(l.indexOf('Dark mode') + 1)
    expect(l.indexOf('Hide setup panel')).toBe(l.indexOf('Full screen') + 1)
  })

  it('Home keeps About and the theme switch in the top bar, without a title', () => {
    render('desktop', true)
    expect(labels()).toEqual(expect.arrayContaining(['About GPRadar', 'Dark mode', 'Full screen']))
    expect(host.querySelector('h1')?.className).toBe('sr')
  })

  it('Full screen calls the handler App gives it (App puts the central view in full screen)', () => {
    const onFullscreen = vi.fn()
    render('desktop', false, onFullscreen)
    const button = [...host.querySelectorAll<HTMLButtonElement>('header button')].find((b) => b.getAttribute('aria-label') === 'Full screen')!
    act(() => button.click())
    expect(onFullscreen).toHaveBeenCalledOnce()
  })

  it('no Full screen button without a handler (no Fullscreen API for elements, e.g. iPhone Safari, or no view)', () => {
    render('phone', false, null)
    expect(labels()).not.toContain('Full screen')
    render('desktop', false, null)
    expect(labels()).not.toContain('Full screen')
  })

  it('phone: no menu button (the bottom nav replaces the drawer); a Settings gear right after the theme switch', () => {
    const onSettings = vi.fn()
    render('phone', false, null, onSettings)
    const l = labels()
    expect(l).not.toContain('Open menu')
    expect(l.indexOf('Settings')).toBe(l.indexOf('Dark mode') + 1)
    act(() => [...host.querySelectorAll<HTMLButtonElement>('header button')].find((b) => b.getAttribute('aria-label') === 'Settings')!.click())
    expect(onSettings).toHaveBeenCalledOnce()
  })

  it('phone Home shows the logo and name as the heading', () => {
    render('phone', true, null, () => {})
    expect(host.querySelector('h1')?.textContent).toBe('GPRadar')
    expect(host.querySelector('h1 svg')).not.toBeNull()
  })

  it('tablet keeps the menu button and has no Settings gear', () => {
    render('tablet', false, null, () => {})
    expect(labels()[0]).toBe('Open menu')
    expect(labels()).not.toContain('Settings')
  })
})
