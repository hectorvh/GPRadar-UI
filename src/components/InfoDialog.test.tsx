// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { InfoDialog } from './InfoDialog'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  // jsdom has <dialog> without showModal() / close().
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('InfoDialog', () => {
  it('ends with the research prototype note and the Limitations, with the test figures', () => {
    act(() => root.render(<InfoDialog open onClose={() => {}} />))
    const dialog = document.querySelector('dialog[open]')!
    const section = dialog.querySelector('section[aria-labelledby="info-limits"]')!
    expect(section).not.toBeNull()
    // the last block of the dialog
    expect(section.parentElement!.lastElementChild).toBe(section)
    const text = section.textContent!
    expect(text).toContain('Research prototype. Detections can be missed or wrong. In tests it found about 90% of buried utilities and 50% of voids*')
    expect(text).toContain('Limitations')
    expect(text).toContain('Locked test set of 83 real scans from the Mendeley dataset (Mojahid et al. 2025), confidence ≥ 0.25, IoU 0.5')
    expect(text).toContain('recall 0.90 for utilities and 0.51 for voids, about 0.55 false boxes per scan')
    expect(text).toContain('mAP@0.5 of the shipped model 0.79')
    expect(text).toContain('Verify results independently.')
  })
})
