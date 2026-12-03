// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { circle, det, runResult20 } from '../lib/fixtures'
import type { Axes, Detection } from '../lib/types'
import { CircleOverlay, PipeLocation } from './CircleOverlay'

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const PROCESSED = 'UFJPQw=='

const axes: Axes = {
  x: { unit: 'm', min: 0, max: 5 },
  y: { unit: 'ns', min: 0, max: 40 },
  depth: { unit: 'm', min: 0, max: 2, velocity_m_ns: 0.11 },
}

const detections: Detection[] = [
  det(1, 0.9, { circle: circle({ x_m: 1, top_depth_m: 0.3, centre_depth_m: 0.5, radius_m: 0.2, status: 'ok' }) }),
  det(2, 0.8, { circle: circle({ x_m: 2, top_depth_m: 0.55, centre_depth_m: 0.8, radius_m: 0.25, status: 'radius_unresolved' }) }),
  det(3, 0.7, { circle: circle({ x_m: 3, top_depth_m: 0.4, centre_depth_m: 0.7, radius_m: 0.15, status: 'poor_fit' }) }),
  det(4, 0.6, { circle: circle({ x_m: 4, status: 'too_few_picks' }) }),
  det(5, 0.5, { circle: circle({ x_m: 4.2, top_depth_m: 1.1, centre_depth_m: null, radius_m: null, status: 'radius_unresolved' }) }),
]

function overlay(selectedId: number | null = null) {
  const doc = new DOMParser().parseFromString(
    renderToStaticMarkup(<CircleOverlay axes={axes} detections={detections} selectedId={selectedId} onSelect={() => {}} />),
    'text/html',
  )
  const mark = (status: string) => doc.querySelector(`[data-status="${status}"]`)
  return { doc, mark }
}

describe('CircleOverlay', () => {
  it('draws each status: solid, dashed with a tick at the top, dotted, and nothing when there are too few picks', () => {
    const { mark } = overlay(1)
    const ok = mark('ok')!
    expect(ok.getAttribute('data-selected')).toBe('true')
    expect(ok.querySelector('[data-ring]')?.hasAttribute('stroke-dasharray')).toBe(false)
    expect(ok.querySelectorAll('[data-cross]')).toHaveLength(2)
    expect(ok.classList.contains('pipe-mark')).toBe(true)
    expect(ok.querySelector('text')).toBeNull()
    expect(overlay().doc.querySelector('.pipe-tag')?.textContent).toBe('#1')
    expect(ok.querySelector('[data-tick]')).toBeNull()

    const unresolved = mark('radius_unresolved')!
    expect(unresolved.querySelector('[data-ring]')?.getAttribute('stroke-dasharray')).toBe('8 5')
    const tick = unresolved.querySelector('[data-tick]')!
    expect(tick.getAttribute('y1')).toBe('0.55')
    expect(tick.getAttribute('y2')).toBe('0.55')
    expect(tick.hasAttribute('stroke-dasharray')).toBe(false)

    const poor = mark('poor_fit')!
    expect(poor.getAttribute('data-muted')).toBe('true')
    expect(poor.querySelector('[data-ring]')?.getAttribute('stroke-dasharray')).toBe('1.5 4')

    expect(overlay().doc.querySelector('[data-status="too_few_picks"]')).toBeNull()

    // No centre and no radius: only the reliable top is drawn, still solid.
    const topOnly = overlay().doc.querySelector('#pipe-circle-5')!
    expect(topOnly.querySelector('[data-ring]')).toBeNull()
    expect(topOnly.querySelector('[data-tick]')?.getAttribute('y1')).toBe('1.1')
  })

  it('selects the detection whose circle was clicked', () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root: Root = createRoot(host)
    let picked: number | null = null
    act(() => root.render(<CircleOverlay axes={axes} detections={detections} selectedId={null} onSelect={(id) => (picked = id)} />))
    act(() => host.querySelector('[data-status="poor_fit"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(picked).toBe(3)
    act(() => root.unmount())
    host.remove()
  })
})

describe('PipeLocation', () => {
  it('uses the depth frame at 1:1 for a 5 m by 2 m profile', () => {
    const result = runResult20()
    result.images = { processed_png: PROCESSED }
    result.input = { ...result.input, width_px: 800, height_px: 200 }
    result.axes = axes
    const doc = new DOMParser().parseFromString(
      renderToStaticMarkup(
        <PipeLocation
          result={result}
          stage="pipes"
          onStage={() => {}}
          preprocessing
          detected
          depth
          shown={result.detections}
          selectedId={null}
          scrollToId={null}
          onSelect={() => {}}
        />,
      ),
      'text/html',
    )
    expect(doc.querySelector('#stage-tab-pipes')?.getAttribute('aria-selected')).toBe('true')
    expect(doc.querySelector('figcaption')?.textContent).toBe('v = 0.110 m/ns (εr 7.4), constant velocity, approximate')
    expect(doc.querySelector<HTMLElement>('[style*="aspect-ratio"]')?.getAttribute('style')).toContain('5 / 2')
    expect(doc.querySelector('.rg-scroll')).not.toBeNull()
    expect(doc.querySelector('.radargram-img')?.getAttribute('src')).toBe(`data:image/png;base64,${PROCESSED}`)
  })
})
