// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../lib/api'
import { StatusBanner } from './StatusBanner'

const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html')
const idle = { status: 'idle' as const, retrying: false, error: null }

function render(p: Partial<Parameters<typeof StatusBanner>[0]> & Record<string, unknown> = {}) {
  return dom(renderToStaticMarkup(<StatusBanner backend="ok" slow={false} onRetryBackend={() => {}} run={idle} {...p} />))
}

describe('StatusBanner', () => {
  it('renders nothing when all is well, and no result warnings even if some are passed', () => {
    const doc = render({ warnings: ['Depth uses a constant velocity and is approximate.'] })
    expect(doc.body.innerHTML).toBe('')
  })

  it('keeps the notice, server waking / down, busy retry and the run error', () => {
    expect(render({ notice: 'The annotated PNG could not be created in this browser' }).querySelector('[role="alert"]')?.textContent).toContain('annotated PNG')
    expect(render({ backend: 'waking', slow: true }).body.textContent).toContain('Starting the detector server')
    expect(render({ backend: 'down' }).querySelector('[role="alert"]')?.textContent).toContain('did not respond')
    expect(render({ run: { ...idle, retrying: true } }).body.textContent).toContain('Server busy, retrying…')
    const error = new ApiError(500, 'internal_error', 'The server failed')
    expect(render({ run: { status: 'error', retrying: false, error } }).querySelector('[role="alert"]')?.textContent).toBe('The server failed')
  })
})
