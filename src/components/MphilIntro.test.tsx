// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SamplesState } from '../hooks/useBackend'
import { LINKS } from '../lib/links'

type Mphil = typeof import('../lib/mphil')

/** Load the components with src/lib/mphil.ts overridden (the flags are build-time constants). */
async function load(over: { SHOW_MPHIL_BANNER?: boolean; TUD_LOGO_MODE?: Mphil['TUD_LOGO_MODE'] } = {}) {
  vi.resetModules()
  vi.doMock('../lib/mphil', async (importOriginal) => ({ ...(await importOriginal<Mphil>()), ...over }))
  const { EmptyState } = await import('./EmptyState')
  const { PrototypeBanner } = await import('./MphilIntro')
  return { EmptyState, PrototypeBanner }
}

afterEach(() => {
  vi.doUnmock('../lib/mphil')
  vi.resetModules()
})

const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html')
const noop = () => {}
const samples: SamplesState = {
  status: 'ok',
  samples: [
    { id: 'u', name: 'Utility (Mendeley)', kind: 'image', default_mode: 'detector', citation: 'Mojahid et al. (2025)', description: 'Real scan' },
    { id: 'g', name: '400 MHz (gprMax)', kind: 'gprmax', default_mode: 'full', citation: 'Warren et al. (2016)', description: 'Simulated' },
  ],
}

async function home(over: Parameters<typeof load>[0] = {}) {
  const { EmptyState } = await load(over)
  return dom(
    renderToStaticMarkup(
      <EmptyState fileError={null} checking={false} showSamples samples={samples} onPickSample={noop} onFile={noop} waking={false} />,
    ),
  )
}

describe('PrototypeBanner', () => {
  it('names the MPhil project and links to GitHub in a new tab', async () => {
    const { PrototypeBanner } = await load()
    const doc = dom(renderToStaticMarkup(<PrototypeBanner />))
    const text = (doc.body.textContent ?? '').replace(/\s+/g, ' ')
    expect(text).toContain(
      'Built by hectorvh for his application to the TU Dublin MPhil project “AGV with GPR Sensor Fusion to Detect Subsurface Anomalies”.',
    )
    expect(doc.querySelector('strong')?.textContent).toBe('“AGV with GPR Sensor Fusion to Detect Subsurface Anomalies”')
    const link = doc.querySelector(`a[href="${LINKS.github}"]`)
    expect(link).not.toBeNull()
    expect(link?.getAttribute('target')).toBe('_blank')
    expect(link?.getAttribute('rel')?.split(' ')).toContain('noopener')
  })

  it('shows the TU Dublin logo for both themes, with alt text', async () => {
    const { PrototypeBanner } = await load({ TUD_LOGO_MODE: 'image' })
    const imgs = [...dom(renderToStaticMarkup(<PrototypeBanner />)).querySelectorAll('.tud-logo img')]
    expect(imgs.map((i) => i.className)).toEqual(['tud-light', 'tud-dark'])
    for (const i of imgs) expect(i.getAttribute('alt')).toBe('TU Dublin, Technological University Dublin')
  })

  it("text mode shows 'TU Dublin' and no image", async () => {
    const { PrototypeBanner } = await load({ TUD_LOGO_MODE: 'text' })
    const doc = dom(renderToStaticMarkup(<PrototypeBanner />))
    expect(doc.querySelector('.tud-logo .tud-text')?.textContent).toBe('TU Dublin')
    expect(doc.querySelectorAll('img')).toHaveLength(0)
  })
})

describe('home screen', () => {
  it('shows the banner when SHOW_MPHIL_BANNER is true', async () => {
    const doc = await home({ SHOW_MPHIL_BANNER: true })
    expect(doc.querySelectorAll('.proto-banner')).toHaveLength(1)
  })

  it('hides the banner when SHOW_MPHIL_BANNER is false', async () => {
    const doc = await home({ SHOW_MPHIL_BANNER: false })
    expect(doc.querySelector('.proto-banner')).toBeNull()
    expect(doc.body.textContent).not.toContain('MPhil')
  })

  it('puts the upload drop and the sample cards before the example figure', async () => {
    const doc = await home()
    const drop = doc.querySelector('label.drop')
    const cards = [...doc.querySelectorAll('.sample-card')]
    const figure = doc.querySelector('figure.home-figure')
    expect(drop).not.toBeNull()
    expect(cards.map((c) => c.textContent)).toEqual(['Utility (Mendeley)Real scan · image', '400 MHz (gprMax)Simulated · gprMax'])
    expect(figure).not.toBeNull()
    for (const el of [drop!, ...cards]) {
      expect(el.compareDocumentPosition(figure!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })
})
