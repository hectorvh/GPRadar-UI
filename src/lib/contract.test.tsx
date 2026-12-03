// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DetectionCards } from '../components/DetectionCards'
import { DetectionsTable } from '../components/DetectionsTable'
import { MetadataForm } from '../components/MetadataForm'
import { Viewer } from '../components/Viewer'
import { detectionsToCsv } from './csv'
import { filterByThreshold } from './detections'
import { runResult, runResult20 } from './fixtures'
import type { Analysis } from './library'
import { shownMeta } from './metadata'
import { METADATA_FIELDS, META_FIELDS, type RunResponse } from './types'

const noop = () => {}
const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html')

/** As the browser gets it from the API (JSON), and as IndexedDB gives a saved analysis back (structured clone). */
const fromApi = (r: RunResponse): RunResponse => JSON.parse(JSON.stringify(r))
const fromLibrary = (r: RunResponse): RunResponse => {
  const saved: Analysis = {
    id: 'a',
    name: r.input.filename,
    createdAt: 1,
    updatedAt: 1,
    pinned: false,
    archived: false,
    projectId: null,
    source: { kind: r.input.kind, label: r.input.filename, sampleId: null },
    mode: r.mode,
    threshold: 0.25,
    result: r,
  }
  return structuredClone(saved).result
}

function render(result: RunResponse) {
  const shown = filterByThreshold(result.detections, 0.25)
  const viewer = dom(
    renderToStaticMarkup(
      <Viewer
        result={result}
        mode={result.mode}
        stage="detections"
        onStage={noop}
        threshold={0.25}
        onThreshold={noop}
        shown={shown}
        selectedId={null}
        scrollToId={null}
        onSelect={noop}
        placeholder=""
        busy={false}
        onRun={null}
        canRun={false}
      />,
    ),
  )
  const table = dom(
    renderToStaticMarkup(
      <DetectionsTable
        shown={shown}
        total={result.detections.length}
        selectedId={null}
        scrollToId={null}
        onSelect={noop}
        onCsv={noop}
        onPng={noop}
        exporting={false}
        threshold={0.25}
      />,
    ),
  )
  const cards = dom(
    renderToStaticMarkup(
      <DetectionCards shown={shown} total={result.detections.length} selectedId={null} scrollToId={null} onSelect={noop} threshold={0.25} />,
    ),
  )
  const sm = shownMeta(result.metadata)
  const form = dom(
    renderToStaticMarkup(<MetadataForm open onToggle={noop} values={sm.strings} onChange={noop} errors={{}} shown={sm} />),
  )
  return { viewer, table, cards, form, strings: sm.strings }
}

const badges = (form: Document) =>
  META_FIELDS.map((f) => form.querySelector(`label[for="m-${f}"] [data-source]`)?.textContent ?? null)

describe('API 1.1 and 2.0 responses', () => {
  it('a 1.1 response (no circle, fit timing, eps_r, offset) parses and renders', () => {
    for (const r of [fromApi(runResult()), fromLibrary(runResult())]) {
      expect(r.detections.every((d) => d.circle === undefined)).toBe(true)
      expect(r.timings_ms.fit).toBeUndefined()
      expect(r.metadata.eps_r).toBeUndefined()
      const { viewer, table, cards, form, strings } = render(r)
      expect(viewer.querySelectorAll('.box')).toHaveLength(1) // 0.9 shown, 0.1 below the threshold
      expect(table.querySelectorAll('tbody tr')).toHaveLength(1)
      expect(cards.querySelectorAll('.det-card')).toHaveLength(1)
      expect(strings).toEqual({ frequency_mhz: '', time_window_ns: '', trace_spacing_m: '', velocity_m_ns: '0.1', eps_r: '', tx_rx_offset_m: '' })
      expect(badges(form)).toEqual([null, null, null, 'default'])
      const csv = detectionsToCsv(r.detections, { mode: r.mode, revision: r.model.revision, threshold: 0.25, velocity: 0.1, date: new Date(0) })
      expect(csv.split('\r\n').filter((l) => /^\d+,/.test(l))).toHaveLength(1)
    }
  })

  it('a 2.0 response (circles, fit timing, six metadata fields, sample source) parses and renders', () => {
    for (const r of [fromApi(runResult20()), fromLibrary(runResult20())]) {
      expect(r.api_version).toBe('2.0.0')
      expect(r.detections.map((d) => d.circle?.status)).toEqual(['ok', 'radius_unresolved'])
      expect(r.detections.map((d) => d.circle?.reason)).toEqual([null, 'apex too flat for the radius'])
      expect(r.detections[1].circle?.radius_m).toBeNull()
      expect(r.timings_ms.fit).toBe(4)
      expect(Object.keys(r.metadata).sort()).toEqual([...METADATA_FIELDS].sort())
      const { viewer, table, cards, form, strings } = render(r)
      expect(viewer.querySelectorAll('.box')).toHaveLength(2)
      expect(table.querySelectorAll('tbody tr')).toHaveLength(2)
      expect(cards.querySelectorAll('.det-card')).toHaveLength(2)
      // the form shows the four form fields only; eps_r and the offset are not inputs yet
      expect(form.querySelectorAll('input')).toHaveLength(4)
      expect(strings).toEqual({
        frequency_mhz: '400',
        time_window_ns: '40',
        trace_spacing_m: '0.005',
        velocity_m_ns: '0.1',
        eps_r: '8.99',
        tx_rx_offset_m: '0',
      })
      expect(badges(form)).toEqual(['sample', 'file', 'file', 'default'])
    }
  })
})
