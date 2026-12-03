// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../lib/settings'
import { SettingsDialog } from './SettingsDialog'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
beforeEach(() => {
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

const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('dialog[open] button')].find((b) => b.textContent === text)

describe('SettingsDialog', () => {
  it('Account: a guest gets Sign in, which calls the sign-in handler', () => {
    const onSignIn = vi.fn()
    act(() => root.render(<SettingsDialog open onClose={() => {}} settings={DEFAULT_SETTINGS} onChange={() => {}} account={null} onSignIn={onSignIn} />))
    expect(document.querySelector('dialog[open] h3')?.textContent).toBe('Account')
    expect(document.querySelector('dialog[open]')!.textContent).toContain('You are using GPRadar as a guest')
    expect(button('Sign out')).toBeUndefined()
    act(() => button('Sign in')!.click())
    expect(onSignIn).toHaveBeenCalledOnce()
  })

  it('Account: signed in shows the email and Sign out', () => {
    const onSignOut = vi.fn()
    act(() =>
      root.render(
        <SettingsDialog open onClose={() => {}} settings={DEFAULT_SETTINGS} onChange={() => {}} account={{ email: 'a@b.co' }} onSignIn={() => {}} onSignOut={onSignOut} />,
      ),
    )
    expect(document.querySelector('dialog[open]')!.textContent).toContain('Signed in as a@b.co')
    expect(button('Sign in')).toBeUndefined()
    act(() => button('Sign out')!.click())
    expect(onSignOut).toHaveBeenCalledOnce()
  })

  it('tells detector mode to use the Full pipeline for raw files', () => {
    act(() => root.render(<SettingsDialog open onClose={() => {}} settings={DEFAULT_SETTINGS} onChange={() => {}} account={null} onSignIn={() => {}} />))
    expect(document.querySelector('dialog[open]')!.textContent).toContain(
      'Only resizes and normalizes for the model. For already processed images. Use Full pipeline for raw files',
    )
  })

  it('View samples says where the samples are shown', () => {
    act(() => root.render(<SettingsDialog open onClose={() => {}} settings={DEFAULT_SETTINGS} onChange={() => {}} account={null} onSignIn={() => {}} />))
    expect(document.querySelector('dialog[open]')!.textContent).toContain(
      'View samplesShow the Samples section in the side menu or the bottom navigation, and the samples on the home screen',
    )
  })
})
