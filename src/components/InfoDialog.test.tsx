// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LINKS } from '../lib/links'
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

const linkTo = (href: string) => document.querySelector(`dialog[open] a[href="${href}"]`)

describe('InfoDialog', () => {
  it('lists each open-source part with its link and licence', () => {
    act(() => root.render(<InfoDialog open onClose={() => {}} />))
    const items = [...document.querySelectorAll('dialog[open] li')].map((li) => li.textContent)
    expect(items).toEqual(['Study pipelineAGPL-3.0', 'Web appMIT', 'APIAGPL-3.0', 'Hugging FaceAGPL-3.0'])
    expect(linkTo(LINKS.model)?.textContent).toBe('Hugging Face')
    expect(linkTo(LINKS.uiLicense)?.textContent).toBe('MIT')
    expect(linkTo(LINKS.docs)?.textContent).toBe('Documentation')
  })

  it('credits both data sources, each with its DOI link', () => {
    act(() => root.render(<InfoDialog open onClose={() => {}} />))
    expect(linkTo(LINKS.dataset)?.textContent).toBe('DOI 10.17632/ww7fd9t325.1')
    expect(linkTo(LINKS.gprmax)?.textContent).toBe('gprMax')
    expect(linkTo(LINKS.gprmaxPaper)?.textContent).toBe('DOI 10.1016/j.cpc.2016.08.020')
  })
})
