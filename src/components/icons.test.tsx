import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SampleIcon } from './icons'

const dashed = (html: string) => html.includes('stroke-dasharray')

describe('SampleIcon', () => {
  it('draws the simulated (dashed) hyperbola only for gprMax samples', () => {
    expect(dashed(renderToStaticMarkup(<SampleIcon kind="gprmax" />))).toBe(true)
    expect(dashed(renderToStaticMarkup(<SampleIcon kind="image" />))).toBe(false)
    expect(dashed(renderToStaticMarkup(<SampleIcon kind="field" />))).toBe(false)
  })
})
