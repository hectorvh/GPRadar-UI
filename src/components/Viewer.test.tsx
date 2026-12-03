// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { circle, det, runResult } from '../lib/fixtures'
import type { Mode, RunResponse } from '../lib/types'
import type { Stage } from './StageTabs'
import { Viewer } from './Viewer'

// Distinct (valid base64) stand-ins for the two images of a run.
const RAW = 'UkFX'
const PROCESSED = 'UFJPQw=='

function run(mode: Mode): RunResponse {
  const r = runResult('scan.png', [det(1, 0.9), det(2, 0.6)])
  return { ...r, mode, images: mode === 'full' ? { raw_png: RAW, processed_png: PROCESSED } : { raw_png: null, processed_png: PROCESSED } }
}

function render(stage: Stage, result: RunResponse | null, mode: Mode = result?.mode ?? 'full') {
  const html = renderToStaticMarkup(
    <Viewer
      result={result}
      mode={mode}
      stage={stage}
      onStage={() => {}}
      threshold={0.25}
      onThreshold={() => {}}
      shown={result?.detections ?? []}
      selectedId={null}
      scrollToId={null}
      onSelect={() => {}}
      placeholder="Ready to run"
      busy={false}
      onRun={null}
      canRun={false}
    />,
  )
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return {
    doc,
    image: doc.querySelector<HTMLImageElement>('.radargram-img')?.getAttribute('src') ?? null,
    boxes: doc.querySelectorAll('.box').length,
    slider: !!doc.querySelector('input[type=range]'),
    panelLabel: doc.querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby'),
  }
}

const png = (b64: string) => `data:image/png;base64,${b64}`

describe('Viewer stages', () => {
  it('draws boxes (and the threshold slider) only on Detections', () => {
    for (const mode of ['full', 'detector'] as const) {
      expect(render('detections', run(mode))).toMatchObject({ boxes: 2, slider: true })
      expect(render('input', run(mode))).toMatchObject({ boxes: 0, slider: false })
    }
    expect(render('preprocessing', run('full'))).toMatchObject({ boxes: 0, slider: false })
  })

  it('full mode: Input is raw_png, Preprocessing and Detections are processed_png', () => {
    const r = run('full')
    expect(render('input', r).image).toBe(png(RAW))
    expect(render('preprocessing', r).image).toBe(png(PROCESSED))
    expect(render('detections', r).image).toBe(png(PROCESSED))
    expect(render('preprocessing', r).panelLabel).toBe('stage-tab-preprocessing')
  })

  it('detector mode: Input is the uploaded image (processed_png), Preprocessing is disabled', () => {
    const r = run('detector')
    const input = render('input', r)
    expect(input.image).toBe(png(PROCESSED))
    expect(input.boxes).toBe(0)
    const pre = input.doc.querySelector('#stage-tab-preprocessing')!
    expect(pre.getAttribute('aria-disabled')).toBe('true')
    expect(pre.getAttribute('title')).toBe('Preprocessing was not run (detector mode)')
    // asked for Preprocessing anyway (e.g. kept from a full-mode run): shows Detections
    const asked = render('preprocessing', r)
    expect(asked.boxes).toBe(2)
    expect(asked.panelLabel).toBe('stage-tab-detections')
  })

  it('before a run: the tabs follow the chosen mode and the placeholder shows', () => {
    const { doc, image } = render('detections', null, 'detector')
    expect(image).toBeNull()
    expect(doc.body.textContent).toContain('Ready to run')
    expect(doc.querySelector('#stage-tab-preprocessing')?.getAttribute('aria-disabled')).toBe('true')
    expect(render('detections', null, 'full').doc.querySelector('#stage-tab-preprocessing')?.getAttribute('aria-disabled')).toBeNull()
  })

  it('disables Migration without a migrated image, using the server warning, and falls back to Detections', () => {
    const r = run('full')
    r.warnings = ['migration skipped: it needs trace spacing and time window']
    const { doc } = render('detections', r)
    const tab = doc.querySelector('#stage-tab-migration')!
    expect(tab.getAttribute('aria-disabled')).toBe('true')
    expect(tab.getAttribute('title')).toBe('migration skipped: it needs trace spacing and time window')
    expect(render('migration', r)).toMatchObject({ boxes: 2, panelLabel: 'stage-tab-detections' })
  })

  it('Migration shows the migrated image on the depth frame, with both overlays on', () => {
    const r = run('full')
    r.images = { ...r.images, migrated_png: 'TUlH' }
    r.input = { ...r.input, width_px: 800, height_px: 200 }
    r.axes = {
      x: { unit: 'm', min: 0, max: 5 },
      y: { unit: 'ns', min: 0, max: 40 },
      depth: { unit: 'm', min: 0, max: 2, velocity_m_ns: 0.11 },
    }
    r.detections = [
      det(1, 0.9, {
        circle: circle({
          x_m: 1,
          top_depth_m: 0.5,
          migrated_focus: { x_m: 1.3, depth_m: 0.9 },
        }),
      }),
    ]
    const { doc, image } = render('migration', r)
    expect(doc.querySelector('#stage-tab-migration')?.getAttribute('aria-selected')).toBe('true')
    expect(doc.querySelector('#stage-tab-migration')?.getAttribute('aria-disabled')).toBeNull()
    expect(image).toBe('data:image/png;base64,TUlH')
    expect(doc.querySelector('figcaption')?.textContent).toBe(
      'Migrated after detection with v = 0.110 m/ns (εr 7.4); constant velocity, zero offset assumed.',
    )
    expect(doc.querySelector<HTMLElement>('[style*="aspect-ratio"]')?.getAttribute('style')).toContain('5 / 2')
    expect(doc.querySelector('[data-faint]')).not.toBeNull()
    expect(doc.querySelector('[data-marker="top"]')?.getAttribute('cy')).toBe('0.5')
    expect(doc.querySelector('[data-marker="focus"]')).not.toBeNull()
    expect(doc.querySelector('[data-field="distance"]')?.textContent).toContain('0.500')
    expect(doc.querySelector('[data-field="check"]')?.textContent).toBe(' check εr')
    const labelled = (text: string) => [...doc.querySelectorAll('label')].find((l) => l.textContent?.includes(text))?.querySelector('input')
    expect(labelled('1:1 scale')?.hasAttribute('checked')).toBe(true)
    expect(labelled('Detection boxes')?.hasAttribute('checked')).toBe(true)
    expect(labelled('Circle tops')?.hasAttribute('checked')).toBe(true)
    expect(doc.body.textContent).toContain('Still open hyperbolas: εr too high (velocity too slow).')
  })

  it('disables Depth when the run has no depth axis', () => {
    const { doc } = render('detections', run('full'))
    const depth = doc.querySelector('#stage-tab-depth')!
    expect(depth.getAttribute('aria-disabled')).toBe('true')
    expect(depth.getAttribute('title')).toBe('Needs the time window (and trace spacing for metres)')
    // asked for Depth anyway: there is nothing to scale, so Detections is shown
    expect(render('depth', run('full')).panelLabel).toBe('stage-tab-detections')
  })

  it('Depth shows the processed image, the velocity caption, and a 5 m by 2 m frame at 1:1', () => {
    const r = run('full')
    r.input = { ...r.input, width_px: 800, height_px: 200 }
    r.axes = {
      x: { unit: 'm', min: 0, max: 5 },
      y: { unit: 'ns', min: 0, max: 40 },
      depth: { unit: 'm', min: 0, max: 2, velocity_m_ns: 0.11 },
    }
    const { doc, image, boxes } = render('depth', r)
    expect(doc.querySelector('#stage-tab-depth')?.getAttribute('aria-disabled')).toBeNull()
    expect(doc.querySelector('#stage-tab-depth')?.getAttribute('aria-selected')).toBe('true')
    expect(image).toBe(png(PROCESSED))
    expect(boxes).toBe(0)
    expect(doc.querySelector('figcaption')?.textContent).toBe('v = 0.110 m/ns (εr 7.4), constant velocity, approximate')
    const frame = doc.querySelector<HTMLElement>('[style*="aspect-ratio"]')
    expect(frame?.getAttribute('style')).toContain('5 / 2')
    expect(doc.querySelector('.rg-scroll')).not.toBeNull()
    const labelled = (text: string) => [...doc.querySelectorAll('label')].find((l) => l.textContent?.includes(text))?.querySelector('input')
    expect(labelled('1:1 scale')?.hasAttribute('checked')).toBe(true)
    expect(labelled('Show detections')?.hasAttribute('checked')).toBe(false)
  })
})
