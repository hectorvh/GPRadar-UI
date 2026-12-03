// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { circle, det, runResult, runResult20 } from '../lib/fixtures'
import type { Detection, RunResponse } from '../lib/types'
import { PipeCards } from './DetectionCards'
import { PIPE_NOTE, PipeTable, pipeRow, pipeTabReason } from './PipeTable'

const noop = () => {}
const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html')

function table(shown: Detection[], velocity: number | null) {
  const doc = dom(renderToStaticMarkup(<PipeTable shown={shown} depthVelocity_m_ns={velocity} selectedId={null} scrollToId={null} onSelect={noop} onCsv={noop} onPng={noop} exporting={false} />))
  const rows = [...doc.querySelectorAll('tbody tr')].map((tr) => ({
    id: tr.querySelector('button')?.textContent,
    conf: tr.querySelector('[data-field="conf"]')?.textContent,
    x: tr.querySelector('[data-field="x"]')?.textContent,
    top: tr.querySelector('[data-field="top"]')?.textContent,
    centre: tr.querySelector('[data-field="centre"]')?.textContent,
    radius: tr.querySelector('[data-field="radius"]')?.textContent,
    rms: tr.querySelector('[data-field="rms"]')?.textContent,
    eps: tr.querySelector('[data-field="eps"]')?.textContent?.replace(/\s*velocity or crossing angle differs\s*/, '').trim(),
    hint: !!tr.querySelector('[data-field="eps-hint"]'),
    status: tr.querySelector('[data-field="status"]')?.textContent,
    reason: tr.querySelector('[data-field="status"]')?.getAttribute('title'),
  }))
  return { rows, text: doc.body.textContent ?? '' }
}

describe('pipeTabReason', () => {
  const withCircle = runResult20()

  it('stays off on an older API, and names εr, spacing and the time window when they are missing', () => {
    expect(pipeTabReason(false, withCircle, withCircle.detections)).toBe('older API')
    expect(pipeTabReason(true, null, [])).toBe('Needs εr, spacing and time window')
    expect(pipeTabReason(true, runResult(), [det(1, 0.9)])).toBe('Needs εr, spacing and time window')

    const spacing: RunResponse = {
      ...withCircle,
      detections: [det(1, 0.9)],
      axes: { ...withCircle.axes, x: { unit: 'trace', min: 0, max: 10 } },
    }
    expect(pipeTabReason(true, spacing, spacing.detections)).toBe('Needs spacing')

    const time: RunResponse = { ...withCircle, detections: [det(1, 0.9)], axes: { ...withCircle.axes, depth: null } }
    expect(pipeTabReason(true, time, time.detections)).toBe('Needs time window')

    const eps: RunResponse = { ...withCircle, detections: [det(1, 0.9)], metadata: { ...withCircle.metadata, eps_r: { value: null, source: 'default' } } }
    expect(pipeTabReason(true, eps, eps.detections)).toBe('Needs εr')
  })

  it('opens when one detection above the threshold has a circle, and says so when none do', () => {
    expect(pipeTabReason(true, withCircle, withCircle.detections)).toBeNull()
    expect(pipeTabReason(true, withCircle, [])).toBe('No detection above the confidence threshold has a circle')
  })
})

describe('PipeTable', () => {
  const run = runResult20()

  it('shows the 2.0 fixture: circle top, radius ± std, fitted εr, and the unresolved radius as dashes', () => {
    const { rows, text } = table(run.detections, run.axes.depth?.velocity_m_ns ?? null)
    expect(rows).toEqual([
      {
        id: '#1',
        conf: '0.91',
        x: '1.250',
        top: '0.420',
        centre: '0.500',
        radius: '0.080 ± 0.015',
        rms: '0.40',
        eps: '8.3',
        hint: false,
        status: 'Good fit',
        reason: null,
      },
      {
        id: '#2',
        conf: '0.47',
        x: '1.250',
        top: '0.420',
        centre: '—',
        radius: '—',
        rms: '0.40',
        eps: '—',
        hint: false,
        status: 'Radius unresolved',
        reason: 'apex too flat for the radius',
      },
    ])
    expect(text).toContain(PIPE_NOTE)
  })

  it('flags fitted εr when it differs from the εr used by more than 20%', () => {
    const fast = det(1, 0.9, { circle: circle({ fitted_velocity_m_ns: 0.05 }) })
    const row = pipeRow(fast, 0.1)
    expect(row?.epsHint).toBe(true)
    expect(row?.eps).toBe('36.0')
    const { rows } = table([fast], 0.1)
    expect(rows[0].hint).toBe(true)
    expect(rows[0].eps).toBe('36.0')
  })

  it('repeats the same values on the phone cards', () => {
    const doc = dom(
      renderToStaticMarkup(<PipeCards shown={run.detections} depthVelocity_m_ns={run.axes.depth?.velocity_m_ns ?? null} selectedId={2} scrollToId={null} onSelect={noop} />),
    )
    const card = (id: string) => doc.querySelector(`[data-id="${id}"]`)
    const field = (id: string, name: string) => card(id)?.querySelector(`[data-field="${name}"]`)?.textContent?.replace(/\s*velocity or crossing angle differs\s*/, '').trim()
    expect(field('1', 'x')).toBe('1.250')
    expect(field('1', 'radius')).toBe('0.080 ± 0.015')
    expect(field('1', 'eps')).toBe('8.3')
    expect(field('1', 'status')).toBe('Good fit')
    expect(field('2', 'centre')).toBe('—')
    expect(field('2', 'status')).toBe('Radius unresolved')
    expect(card('2')?.querySelector('button')?.getAttribute('aria-pressed')).toBe('true')
    expect(doc.body.textContent).toContain(PIPE_NOTE)
  })
})
