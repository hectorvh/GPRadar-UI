// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { STAGE_TAB_ID, StageTabs, type Stage } from './StageTabs'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
/** Last stage the tabs asked for. */
let picked: Stage | null

beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  picked = null
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

/** StageTabs with its own state, as App holds it. */
function Harness({ first, preprocessing }: { first: Stage; preprocessing: boolean }) {
  const [stage, setStage] = useState<Stage>(first)
  return (
    <StageTabs
      stage={stage}
      onStage={(s) => {
        picked = s
        setStage(s)
      }}
      preprocessing={preprocessing}
      controls="radargram"
    />
  )
}

function render(first: Stage, preprocessing: boolean) {
  act(() => root.render(<Harness first={first} preprocessing={preprocessing} />))
}
const tabs = () => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
const tab = (s: Stage) => host.querySelector<HTMLButtonElement>(`#${STAGE_TAB_ID}${s}`)!
const selected = () => tabs().filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent)
const press = (key: string) => act(() => void (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))

describe('StageTabs', () => {
  it('shows Input, Preprocessing, Detections in pipeline order (later stages not yet)', () => {
    render('detections', true)
    expect(host.querySelector('[role="tablist"]')).not.toBeNull()
    expect(tabs().map((t) => t.textContent)).toEqual(['Input', 'Preprocessing', 'Detections'])
    for (const t of tabs()) expect(t.getAttribute('aria-controls')).toBe('radargram')
    expect(selected()).toEqual(['Detections'])
    // roving tabindex: only the selected tab is in the Tab order
    expect(tabs().map((t) => t.tabIndex)).toEqual([-1, -1, 0])
  })

  it('keeps Preprocessing in place but disabled, with the reason, in detector mode', () => {
    render('detections', false)
    expect(tabs().map((t) => t.textContent)).toEqual(['Input', 'Preprocessing', 'Detections'])
    const pre = tab('preprocessing')
    expect(pre.getAttribute('aria-disabled')).toBe('true')
    expect(pre.title).toBe('Preprocessing was not run (detector mode)')
    act(() => pre.click())
    expect(picked).toBeNull()
    expect(selected()).toEqual(['Detections'])
    expect(tab('input').getAttribute('aria-disabled')).toBeNull()
  })

  it('moves between tabs with the arrow keys, Home and End, and focuses the new tab', () => {
    render('input', true)
    act(() => tab('input').focus())
    press('ArrowRight')
    expect(selected()).toEqual(['Preprocessing'])
    expect(document.activeElement).toBe(tab('preprocessing'))
    press('ArrowRight')
    expect(selected()).toEqual(['Detections'])
    press('ArrowRight') // wraps around
    expect(selected()).toEqual(['Input'])
    press('ArrowLeft')
    expect(selected()).toEqual(['Detections'])
    press('Home')
    expect(selected()).toEqual(['Input'])
    press('End')
    expect(selected()).toEqual(['Detections'])
    expect(document.activeElement).toBe(tab('detections'))
    expect(tabs().map((t) => t.tabIndex)).toEqual([-1, -1, 0])
  })

  it('skips the disabled Preprocessing tab when moving with the keys', () => {
    render('input', false)
    act(() => tab('input').focus())
    press('ArrowRight')
    expect(selected()).toEqual(['Detections'])
    press('ArrowLeft')
    expect(selected()).toEqual(['Input'])
  })
})
