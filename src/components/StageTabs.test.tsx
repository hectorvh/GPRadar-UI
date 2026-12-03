// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_STEP_CHOICE } from '../lib/types'
import { STAGE_TAB_ID, StageTabs, type Stage } from './StageTabs'
import { StepsProvider } from './StepChecklist'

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
function Harness({
  first,
  preprocessing,
  depth = false,
  pipes,
  pipesReason,
}: {
  first: Stage
  preprocessing: boolean
  depth?: boolean
  pipes?: boolean
  pipesReason?: string
}) {
  const [stage, setStage] = useState<Stage>(first)
  return (
    <StageTabs
      stage={stage}
      onStage={(s) => {
        picked = s
        setStage(s)
      }}
      preprocessing={preprocessing}
      depth={depth}
      {...(pipes === undefined ? {} : { pipes })}
      {...(pipesReason === undefined ? {} : { pipesReason })}
      controls="radargram"
    />
  )
}

function render(first: Stage, preprocessing: boolean, depth = false, pipes?: boolean, pipesReason?: string) {
  act(() => root.render(<Harness first={first} preprocessing={preprocessing} depth={depth} pipes={pipes} pipesReason={pipesReason} />))
}
const tabs = () => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
const tab = (s: Stage) => host.querySelector<HTMLButtonElement>(`#${STAGE_TAB_ID}${s}`)!
const selected = () => tabs().filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent)
const press = (key: string) => act(() => void (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))

describe('StageTabs', () => {
  it('shows Input, Preprocessing, Detections, Migration, Depth, Pipe location in pipeline order', () => {
    render('detections', true)
    expect(host.querySelector('[role="tablist"]')).not.toBeNull()
    expect(tabs().map((t) => t.textContent)).toEqual(['Input', 'Preprocessing', 'Detections', 'Migration', 'Depth', 'Pipe location'])
    for (const t of tabs()) expect(t.getAttribute('aria-controls')).toBe('radargram')
    expect(selected()).toEqual(['Detections'])
    // roving tabindex: only the selected tab is in the Tab order
    expect(tabs().map((t) => t.tabIndex)).toEqual([-1, -1, 0, -1, -1, -1])
  })

  it('keeps Preprocessing in place but disabled, with the reason, in detector mode', () => {
    render('detections', false)
    expect(tabs().map((t) => t.textContent)).toEqual(['Input', 'Preprocessing', 'Detections', 'Migration', 'Depth', 'Pipe location'])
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
    expect(tabs().map((t) => t.tabIndex)).toEqual([-1, -1, 0, -1, -1, -1])
  })

  it('disables Depth when there is no depth axis, and selects it when there is', () => {
    render('detections', true)
    const off = tab('depth')
    expect(off.getAttribute('aria-disabled')).toBe('true')
    expect(off.title).toBe('Needs the time window (and trace spacing for metres)')
    act(() => off.click())
    expect(picked).toBeNull()

    render('detections', true, true)
    expect(tab('depth').getAttribute('aria-disabled')).toBeNull()
    act(() => tab('detections').focus())
    press('ArrowRight')
    expect(selected()).toEqual(['Depth'])
    expect(document.activeElement).toBe(tab('depth'))
  })

  it('disables Pipe location until a circle can be shown, then selects it after Depth', () => {
    render('detections', true, true)
    const off = tab('pipes')
    expect(off.getAttribute('aria-disabled')).toBe('true')
    expect(off.title).toBe('older API')
    act(() => off.click())
    expect(picked).toBeNull()

    render('detections', true, false, false, 'Needs εr, spacing and time window')
    expect(tab('pipes').getAttribute('aria-disabled')).toBe('true')
    expect(tab('pipes').title).toBe('Needs εr, spacing and time window')

    render('depth', true, true, true)
    expect(tab('pipes').getAttribute('aria-disabled')).toBeNull()
    act(() => tab('depth').click())
    act(() => tab('depth').focus())
    press('ArrowRight')
    expect(selected()).toEqual(['Pipe location'])
    expect(document.activeElement).toBe(tab('pipes'))
  })

  it('skips the disabled Preprocessing tab when moving with the keys', () => {
    render('input', false)
    act(() => tab('input').focus())
    press('ArrowRight')
    expect(selected()).toEqual(['Detections'])
    press('ArrowLeft')
    expect(selected()).toEqual(['Input'])
  })

  it('hides Depth, Migration and Pipe location when the setup turns them off', () => {
    act(() =>
      root.render(
        <StageTabs
          stage="detections"
          onStage={() => {}}
          preprocessing
          depth
          migration
          pipes
          showDepth={false}
          showMigration={false}
          showPipes={false}
          controls="radargram"
        />,
      ),
    )
    expect(tabs().map((t) => t.textContent)).toEqual(['Input', 'Preprocessing', 'Detections'])
  })
})

describe('processing steps', () => {
  it('shows no checklist under the tabs on Preprocessing (the steps live in the right panel)', () => {
    const control = { choice: DEFAULT_STEP_CHOICE, onChange: () => {}, kind: 'gprmax' as const, mode: 'full' as const, supportsSteps: true, processing: null }
    act(() =>
      root.render(
        <StepsProvider value={control}>
          <Harness first="preprocessing" preprocessing />
        </StepsProvider>,
      ),
    )
    expect(host.querySelector('#' + STAGE_TAB_ID + 'preprocessing')?.getAttribute('aria-selected')).toBe('true')
    expect(host.querySelector('[aria-label="Processing steps"]')).toBeNull()
    expect(host.querySelectorAll('input[type="checkbox"]')).toHaveLength(0)
  })
})
