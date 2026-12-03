import { useState } from 'react'
import { NAV_TITLES, SampleSearch, SectionAction, SectionBody, sampleSearchShown, sectionCount, type NavSectionId, type NavSectionsProps } from './LeftNav'

/**
 * Phones: one section of the side menu (Samples, Projects or Analyses) as a page of its own,
 * opened from the bottom nav. Same lists, + buttons, item menus and texts as the menu.
 */
export function NavPage({ page, ...p }: NavSectionsProps & { page: NavSectionId }) {
  const [query, setQuery] = useState('')
  const count = sectionCount(page, p)
  const headingId = `nav-page-${page}`
  return (
    <section className="nav-page" aria-labelledby={headingId}>
      <div className="nav-page-head">
        <h2 id={headingId}>{NAV_TITLES[page]}</h2>
        {count != null && count > 0 && <span className="sec-count">{count}</span>}
        <span style={{ marginLeft: 'auto', display: 'inline-flex' }}>
          <SectionAction id={page} p={p} />
        </span>
      </div>
      {page === 'samples' && sampleSearchShown(p.samples) && <SampleSearch id="page-search" value={query} onChange={setQuery} />}
      <div className="nav-page-list">
        <SectionBody id={page} p={p} query={page === 'samples' ? query : ''} />
      </div>
    </section>
  )
}
