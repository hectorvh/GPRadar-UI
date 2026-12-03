// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { SamplesState } from '../hooks/useBackend'
import { EmptyState } from './EmptyState'
import { HomePanel } from './HomePanel'

const noop = () => {}
const samples = {
  status: 'ok',
  samples: [{ id: 's1', name: 'Utility (Mendeley)', kind: 'image', description: '' }],
} as unknown as SamplesState

const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html')
const home = (showSamples = true, infoInPanel = false) =>
  dom(
    renderToStaticMarkup(
      <EmptyState showSamples={showSamples} samples={samples} onPickSample={noop} onFile={noop} infoInPanel={infoInPanel} waking={false} />,
    ),
  )

describe('Home', () => {
  it('has no analysis controls (no upload area, no step 1)', () => {
    const doc = home()
    expect(doc.body.textContent).not.toContain('Input B-Scan')
    expect(doc.querySelector('input[type="file"]')).toBeNull()
  })

  it('puts the samples last, after the steps', () => {
    const section = home().querySelector('section.empty')!
    const last = section.lastElementChild!
    expect(last.className).toBe('sample-section')
    expect(last.textContent).toContain('Utility (Mendeley)')
    expect(last.previousElementSibling?.className).toBe('steps')
  })

  it('hides the samples when switched off in Settings', () => {
    expect(home(false).querySelector('.sample-section')).toBeNull()
  })

  it('has no Start an analysis button', () => {
    const buttons = [...home().querySelectorAll('button')].map((b) => b.textContent)
    expect(buttons).not.toContain('Start an analysis')
  })

  it('leaves the title and steps to the right panel on desktop and tablet', () => {
    const doc = home(true, true)
    expect(doc.querySelector('#empty-title')).toBeNull()
    expect(doc.querySelector('.steps')).toBeNull()
    expect(doc.querySelector('.proto-banner')).not.toBeNull()
  })
})

describe('Home panel', () => {
  const doc = dom(renderToStaticMarkup(<HomePanel width={320} showSamples />))
  it('holds the title and the steps; About and the theme switch stay in the top bar', () => {
    const panel = doc.querySelector('aside.home-panel')!
    expect(panel.querySelector('#empty-title')?.textContent).toContain('Detect buried objects')
    expect(panel.querySelectorAll('.steps li').length).toBe(3)
    expect(panel.querySelector('[aria-label="Dark mode"]')).toBeNull()
  })
})
