// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BottomNav, type NavItemId } from './BottomNav'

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
})

function render(active: NavItemId, showSamples = true, onSelect: (id: NavItemId) => void = () => {}) {
  act(() => root.render(<BottomNav active={active} showSamples={showSamples} onSelect={onSelect} />))
}
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>('nav[aria-label="Main"] button')]

describe('BottomNav', () => {
  it('lists Home, Samples, Projects and Analyses, each an icon over a label', () => {
    render('home')
    expect(buttons().map((b) => b.textContent)).toEqual(['Home', 'Samples', 'Projects', 'Analyses'])
    for (const b of buttons()) {
      expect(b.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
      expect(b.querySelector('svg')!.getAttribute('width')).toBe('24')
      expect(b.querySelector('.bnav-label')).not.toBeNull()
    }
  })

  it.each([
    ['home', 'Home'],
    ['samples', 'Samples'],
    ['projects', 'Projects'],
    ['analyses', 'Analyses'],
  ] as const)('marks %s as the current page', (id, label) => {
    render(id)
    const on = buttons().filter((b) => b.getAttribute('aria-current') === 'page')
    expect(on.map((b) => b.textContent)).toEqual([label])
    expect(on[0].classList.contains('on')).toBe(true)
  })

  it('draws the three mini icons in the text colour (currentColor), not the muted colour', () => {
    render('home')
    for (const b of buttons().slice(1)) expect((b.querySelector('svg') as SVGElement).style.stroke).toBe('currentcolor')
  })

  it('calls onSelect with the tapped item', () => {
    const onSelect = vi.fn()
    render('home', true, onSelect)
    for (const b of buttons()) act(() => b.click())
    expect(onSelect.mock.calls.map((c) => c[0])).toEqual(['home', 'samples', 'projects', 'analyses'])
  })

  it('has no Samples item when samples are hidden in Settings', () => {
    render('home', false)
    expect(buttons().map((b) => b.textContent)).toEqual(['Home', 'Projects', 'Analyses'])
  })
})
