import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { OLD_SEC_WARNING, ResultNotes, shownNotes } from './ResultNotes'

describe('ResultNotes', () => {
  it('lists the notes as a status list (class "note")', () => {
    const html = renderToStaticMarkup(<ResultNotes warnings={['Depth uses a constant velocity and is approximate.', 'Migration assumes one constant velocity and zero Tx-Rx offset.']} />)
    expect(html).toContain('class="note result-notes"')
    expect(html).toContain('role="status"')
    expect(html.match(/<li>/g)).toHaveLength(2)
  })

  it('never shows the old SEC sentence, and renders nothing when it was the only note', () => {
    expect(shownNotes([OLD_SEC_WARNING, 'Depth uses a constant velocity and is approximate.'])).toEqual(['Depth uses a constant velocity and is approximate.'])
    expect(shownNotes([` ${OLD_SEC_WARNING} `])).toEqual([])
    expect(renderToStaticMarkup(<ResultNotes warnings={[OLD_SEC_WARNING]} />)).toBe('')
    expect(renderToStaticMarkup(<ResultNotes warnings={[]} />)).toBe('')
  })
})
