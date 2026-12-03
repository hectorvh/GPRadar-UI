// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { InputKind, Mode } from '../lib/types'
import { ModeToggle } from './ModeToggle'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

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

const HINT = 'Only resizes and normalizes for the model. For already processed images. Use Full pipeline for raw files'

function render(mode: Mode, kind: InputKind | null) {
  function Harness() {
    const [current, setCurrent] = useState(mode)
    return <ModeToggle mode={current} onMode={setCurrent} kind={kind} modes={{ full: true, detector: true }} />
  }
  act(() => root.render(<Harness />))
}

describe('ModeToggle', () => {
  it('tells detector mode to use the Full pipeline for raw files, with no warning box', () => {
    render('detector', 'gprmax')
    expect(host.textContent).toContain(HINT)
    expect(host.textContent).not.toContain('Raw data without preprocessing')
    expect(host.querySelector('[role="alert"]')).toBeNull()
    expect(host.querySelector('button[aria-label^="Reset "]')).toBeNull()
  })

  it('keeps the image warning in the full pipeline', () => {
    render('full', 'image')
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('This looks like an image')
  })
})
