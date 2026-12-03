// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_STEP_CHOICE, STEP_NAMES, type Mode, type Processing, type StepChoice } from '../lib/types'
import { StepChecklist, type StepsControl } from './StepChecklist'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const processing: Processing = {
  steps_available: [...STEP_NAMES],
  steps_run: ['time_zero', 'dewow', 'bandpass', 'gain'],
  steps_skipped: [{ name: 'background', reason: 'not requested' }],
  parameters: {
    dewow_ns: 5,
    band_low_hz: 200e6,
    band_high_hz: 800e6,
    gain_method: 'agc',
    agc_ns: 40,
    sec_attenuation_db_m: null,
    sec_max_gain_db: null,
    sec_power: null,
  },
}

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function render(extra: Partial<StepsControl> = {}) {
  const props: StepsControl = {
    choice: { ...DEFAULT_STEP_CHOICE, enabled: [...DEFAULT_STEP_CHOICE.enabled] },
    onChange: () => {},
    kind: 'gprmax',
    mode: 'full',
    supportsSteps: true,
    processing: null,
    ...extra,
  }
  act(() => root.render(<StepChecklist {...props} />))
}

const boxes = () => [...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
const status = (step: string) => host.querySelector(`[data-step="${step}"] .src`)?.textContent
const gainButton = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Gain method"] button')].find((b) => b.textContent === label)!

describe('StepChecklist', () => {
  it('lists the five steps in run order, with their labels and explanations', () => {
    render()
    expect(boxes().map((b) => b.getAttribute('aria-label'))).toEqual(['Time zero', 'Dewow', 'Background removal', 'Band-pass', 'Gain'])
    expect(host.textContent).toContain('1 Time zero')
    expect(host.textContent).toContain('aligns every trace to the direct wave')
    expect(host.textContent).toContain('2 Dewow')
    expect(host.textContent).toContain('removes the slow low-frequency drift')
    expect(host.textContent).toContain('3 Background removal')
    expect(host.textContent).toContain('subtracts the mean trace (removes flat bands)')
    expect(host.textContent).toContain('4 Band-pass')
    expect(host.textContent).toContain("keeps the antenna's frequency band")
    expect(host.textContent).toContain('5 Gain')
    expect(host.textContent).toContain('true relative amplitudes are lost')
    expect(boxes().every((b) => b.checked && !b.disabled)).toBe(true)
  })

  it('shows a skip reason after a run, and no ran label, and the band', () => {
    render({ processing })
    expect(status('time_zero')).toBeUndefined()
    expect(status('dewow')).toBeUndefined()
    expect(status('bandpass')).toBeUndefined()
    expect(status('background')).toBe('switched off')
    expect(status('gain')).toBeUndefined()
    expect(host.textContent).not.toContain('ran')
    expect(host.textContent).toContain("keeps the antenna's frequency band (200-800 MHz)")
    expect(host.textContent).toContain('true relative amplitudes are lost')
    expect(host.textContent).not.toContain('evens out amplitudes over a window')

    render({
      processing: {
        ...processing,
        steps_run: ['background', 'bandpass', 'gain'],
        steps_skipped: [
          { name: 'time_zero', reason: 'no time zero for images' },
          { name: 'dewow', reason: 'detector mode' },
        ],
      },
    })
    expect(status('time_zero')).toBe('not for images')
    expect(status('dewow')).toBe('detector mode')
  })

  it('keeps Time zero off for an image', () => {
    render({ kind: 'image' })
    const timeZero = boxes()[0]
    expect(timeZero.getAttribute('aria-label')).toBe('Time zero')
    expect(timeZero.checked).toBe(false)
    expect(timeZero.disabled).toBe(true)
    expect(status('time_zero')).toBe('not for images')
    expect(boxes().slice(1).every((b) => b.checked && !b.disabled)).toBe(true)
  })

  it('hides the step list in detector mode and shows the same choice again in full', () => {
    function Harness() {
      const [mode, setMode] = useState<Mode>('full')
      const [choice, setChoice] = useState<StepChoice>({ ...DEFAULT_STEP_CHOICE, enabled: [...DEFAULT_STEP_CHOICE.enabled] })
      return (
        <>
          <button type="button" onClick={() => setMode((m) => (m === 'full' ? 'detector' : 'full'))}>
            Switch mode
          </button>
          <StepChecklist choice={choice} onChange={setChoice} kind="gprmax" mode={mode} supportsSteps processing={null} />
        </>
      )
    }
    act(() => root.render(<Harness />))
    const dewow = () => boxes().find((b) => b.getAttribute('aria-label') === 'Dewow')!
    act(() => dewow().click())
    expect(dewow().checked).toBe(false)
    act(() => host.querySelector('button')!.click())
    expect(host.querySelector('[aria-label="Processing steps"]')).toBeNull()
    expect(host.textContent).not.toContain('switch to Full to choose steps')
    expect(host.querySelector('[aria-label="Gain method"]')).toBeNull()
    act(() => host.querySelector('button')!.click())
    expect(host.querySelector('[aria-label="Processing steps"]')).not.toBeNull()
    expect(dewow().checked).toBe(false)
  })

  it('puts each description directly under its title row', () => {
    render({ baseline: { ...DEFAULT_STEP_CHOICE, enabled: [...DEFAULT_STEP_CHOICE.enabled] } })
    const rows = [...host.querySelectorAll('li[data-step]')]
    expect(rows.map((row) => row.getAttribute('data-step'))).toEqual([...STEP_NAMES])
    for (const row of rows) {
      const head = row.firstElementChild
      const next = head?.nextElementSibling
      expect(head?.classList.contains('step-head')).toBe(true)
      expect(next?.classList.contains('step-help')).toBe(true)
      expect(head?.querySelector('.reset-slot')).toBeNull()
      expect(row.querySelector(':scope > .reset-slot')).toBeNull()
    }
    expect(host.querySelector('button[aria-label="Reset Gain method to the run\'s value"]')).toBeNull()
  })

  it('is read-only on API 1.1 and shows no ran label', () => {
    render({ supportsSteps: false })
    expect(boxes().every((b) => b.checked && b.disabled)).toBe(true)
    expect(host.textContent).toContain('step choice needs API 2.0')
    for (const step of STEP_NAMES) expect(status(step)).toBeUndefined()
    expect(host.textContent).not.toContain('ran')
  })

  it('disables the gain toggle when Gain is unticked, and keeps the SEC values', () => {
    function Harness() {
      const [choice, setChoice] = useState<StepChoice>({ ...DEFAULT_STEP_CHOICE, enabled: [...DEFAULT_STEP_CHOICE.enabled] })
      return <StepChecklist choice={choice} onChange={setChoice} kind="gprmax" mode="full" supportsSteps processing={null} />
    }
    act(() => root.render(<Harness />))
    expect(gainButton('AGC').disabled).toBe(false)
    expect(gainButton('SEC').disabled).toBe(false)

    act(() => gainButton('SEC').click())
    expect(host.textContent).toContain('relative amplitudes are kept')
    expect(host.textContent).toContain('Attenuation ≈ 1.69 × σ (mS/m) / √εr')
    // No disclaimer under SEC (the API's old sentence, or any alert).
    expect(host.textContent).not.toContain('trained on AGC-style images')
    expect(host.querySelector('[role="alert"]')).toBeNull()
    const attenuation = host.querySelector<HTMLInputElement>('input[aria-label="SEC attenuation in dB/m"]')!
    const maxGain = host.querySelector<HTMLInputElement>('input[aria-label="SEC max gain in dB"]')!
    const power = host.querySelector<HTMLInputElement>('input[aria-label="SEC power"]')!
    expect([attenuation.value, maxGain.value, power.value]).toEqual(['2', '60', '1'])

    act(() => boxes().find((b) => b.getAttribute('aria-label') === 'Gain')!.click())
    expect(gainButton('AGC').disabled).toBe(true)
    expect(gainButton('SEC').disabled).toBe(true)
    expect(attenuation.disabled).toBe(true)
    expect(maxGain.disabled).toBe(true)
    expect(power.disabled).toBe(true)
    expect([attenuation.value, maxGain.value, power.value]).toEqual(['2', '60', '1'])
    expect(host.textContent).not.toContain('The detector was trained on AGC-style images')
  })

  it('puts SEC left and AGC right in the gain toggle, and marks the choice', () => {
    render({ choice: { ...DEFAULT_STEP_CHOICE, enabled: [...DEFAULT_STEP_CHOICE.enabled], gain: 'sec' } })
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Gain method"] button')]
    expect(buttons.map((b) => b.textContent)).toEqual(['SEC', 'AGC'])
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
  })
})
