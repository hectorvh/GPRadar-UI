import { useEffect, useState, type ReactNode } from 'react'
import type { SamplesState } from '../hooks/useBackend'
import { LINKS } from '../lib/links'
import { isCatalogSample } from '../lib/settings'
import { sampleKindLabel, shortCitation } from '../lib/source'
import type { Sample } from '../lib/types'
import { ChevronIcon, CloseIcon, GearIcon, GithubIcon, LogoIcon, PanelLeftIcon, PlusIcon, SampleIcon, UserIcon, WarnIcon } from './icons'

/**
 * What the Samples, Projects and Analyses sections show. The side menu (LeftNav) and the
 * phone list pages (NavPage) render the same parts from these props.
 */
export interface NavSectionsProps {
  samples: SamplesState
  activeSampleId: string | null
  onPickSample: (s: Sample) => void
  onNewAnalysis: () => void
  onNewProject: () => void
  /** Opens the catalog dialog. Set only when the API lists catalog samples (featured: false). */
  onAddSamples?: () => void
  /** Removes an added catalog sample from this browser. Featured samples have no remove button. */
  onRemoveAdded?: (id: string) => void
  /** Lists built by App (LibraryNav). */
  projectsNav: ReactNode
  analysesNav: ReactNode
  /** Projects and independent analyses listed (not archived), for the section counters. */
  projectCount: number
  analysisCount: number
}

interface Props extends NavSectionsProps {
  /** 'column': resizable column (desktop). 'drawer': inside the side-menu drawer (tablets). */
  variant?: 'column' | 'drawer'
  /** Column width; not used in the drawer. */
  width?: number
  onHide: () => void
  onSignIn: () => void
  onSettings: () => void
  /** Settings → View samples. */
  showSamples: boolean
  /** Logo click: back to the home screen. */
  onHome: () => void
}

/** Show the search box only when the list is long enough to need it. */
const SEARCH_FROM = 6
const SECTIONS_KEY = 'gpradar-nav-sections'

export type NavSectionId = 'samples' | 'projects' | 'analyses'

/** Section titles: the side menu headings and the phone page headings. */
// eslint-disable-next-line react-refresh/only-export-components
export const NAV_TITLES: Record<NavSectionId, string> = { samples: 'Samples', projects: 'Projects', analyses: 'Analyses' }

function loadSections(): Record<NavSectionId, boolean> {
  const def = { samples: true, projects: true, analyses: true }
  try {
    const raw = JSON.parse(localStorage.getItem(SECTIONS_KEY) ?? 'null') as Partial<Record<NavSectionId, unknown>> | null
    return {
      samples: typeof raw?.samples === 'boolean' ? raw.samples : def.samples,
      projects: typeof raw?.projects === 'boolean' ? raw.projects : def.projects,
      analyses: typeof raw?.analyses === 'boolean' ? raw.analyses : def.analyses,
    }
  } catch {
    return def
  }
}

const muted = { margin: 0, padding: '0 10px', fontSize: 13, color: 'var(--muted)' } as const

/** The samples whose name, description or citation contains the search text. */
// eslint-disable-next-line react-refresh/only-export-components
export function filterSamples(samples: SamplesState, query: string): Sample[] {
  const q = query.trim().toLowerCase()
  const all = samples.status === 'ok' ? samples.samples : []
  return all.filter((s) => !q || `${s.name} ${s.description} ${s.citation}`.toLowerCase().includes(q))
}

/** True when the sample list is long enough for a search box. */
// eslint-disable-next-line react-refresh/only-export-components
export function sampleSearchShown(samples: SamplesState): boolean {
  return samples.status === 'ok' && samples.samples.length >= SEARCH_FROM
}

/** The counter next to a section title (none while samples load or failed). */
// eslint-disable-next-line react-refresh/only-export-components
export function sectionCount(id: NavSectionId, p: NavSectionsProps): number | undefined {
  if (id === 'samples') return p.samples.status === 'ok' ? p.samples.samples.length : undefined
  return id === 'projects' ? p.projectCount : p.analysisCount
}

/** The search box above the samples. */
export function SampleSearch({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="field">
      <label htmlFor={id} className="sr">
        Search samples
      </label>
      <input id={id} type="search" placeholder="Search samples" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

/** The + at the end of a section heading: add samples, new project, new analysis. */
export function SectionAction({ id, p }: { id: NavSectionId; p: NavSectionsProps }) {
  if (id === 'samples') {
    if (!p.onAddSamples) return null
    return (
      <button type="button" className="sec-action" aria-label="Add samples" title="Add samples" onClick={p.onAddSamples}>
        <PlusIcon />
      </button>
    )
  }
  const label = id === 'projects' ? 'New project' : 'New analysis'
  return (
    <button type="button" className="sec-action" aria-label={label} title={label} onClick={id === 'projects' ? p.onNewProject : p.onNewAnalysis}>
      <PlusIcon />
    </button>
  )
}

/** The list of a section, with its loading, error and empty texts. */
export function SectionBody({ id, p, query = '' }: { id: NavSectionId; p: NavSectionsProps; query?: string }) {
  if (id === 'projects') return <>{p.projectsNav}</>
  if (id === 'analyses') return <>{p.analysesNav}</>
  return <SampleList p={p} list={filterSamples(p.samples, query)} />
}

function SampleList({ p, list }: { p: NavSectionsProps; list: Sample[] }) {
  const { samples, activeSampleId, onPickSample, onRemoveAdded } = p
  return (
    <>
      {samples.status === 'loading' && (
        <div aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '0 4px' }}>
          <span className="sr">Loading samples…</span>
          {[0, 1, 2].map((i) => (
            <span key={i} className="skeleton" style={{ height: 44 }} />
          ))}
        </div>
      )}
      {samples.status === 'error' && <p style={muted}>Samples are unavailable right now</p>}
      {samples.status === 'ok' && list.length === 0 && <p style={muted}>No samples match</p>}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {list.map((s) => {
          const on = s.id === activeSampleId
          // Catalog samples this browser added can be removed; featured ones cannot.
          const removable = isCatalogSample(s) && !!onRemoveAdded
          const button = (
            <button
              type="button"
              className={'proj sample' + (on ? ' on' : '')}
              aria-current={on ? 'true' : undefined}
              aria-describedby={`cite-${s.id}`}
              title={s.description}
              onClick={() => onPickSample(s)}
              style={removable ? { width: '100%', paddingRight: 36 } : undefined}
            >
              <SampleIcon kind={s.kind} />
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, gap: 1 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 400 }}>{sampleKindLabel(s.kind)}</span>
              </span>
            </button>
          )
          return (
            <li key={s.id}>
              {removable ? (
                // proj-row shows the × on hover and focus, and always on touch (same as project options).
                <div className="proj-row">
                  {button}
                  <button
                    type="button"
                    className="proj-dots"
                    aria-label={`Remove ${s.name}`}
                    title={`Remove ${s.name}`}
                    style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', margin: 0 }}
                    onClick={() => onRemoveAdded?.(s.id)}
                  >
                    <CloseIcon />
                  </button>
                </div>
              ) : (
                button
              )}
              <p className="cite" id={`cite-${s.id}`} title={s.citation}>
                {shortCitation(s.citation)}
              </p>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** Collapsible section: the heading is a button that opens or hides the list. */
function Section({ id, open, onToggle, p, query }: { id: NavSectionId; open: boolean; onToggle: () => void; p: NavSectionsProps; query: string }) {
  const count = sectionCount(id, p)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div className="sec-head">
        <button type="button" className="sec-toggle" aria-expanded={open} aria-controls={`sec-${id}`} onClick={onToggle}>
          <span className="sec-title">{NAV_TITLES[id]}</span>
          {count != null && count > 0 && <span className="sec-count">{count}</span>}
          <span style={{ marginLeft: 'auto', display: 'inline-flex' }}>
            <ChevronIcon open={open} />
          </span>
        </button>
        <SectionAction id={id} p={p} />
      </div>
      {open && (
        <div id={`sec-${id}`} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <SectionBody id={id} p={p} query={query} />
        </div>
      )}
    </div>
  )
}

export function LeftNav({ variant = 'column', width, onHide, onSignIn, onSettings, showSamples, onHome, ...p }: Props) {
  const [query, setQuery] = useState('')
  const [moreOpen, setMoreOpen] = useState(false)
  const [open, setOpen] = useState(loadSections)

  useEffect(() => {
    try {
      localStorage.setItem(SECTIONS_KEY, JSON.stringify(open))
    } catch {
      /* not persisted */
    }
  }, [open])

  const toggle = (id: NavSectionId) => () => setOpen((o) => ({ ...o, [id]: !o[id] }))
  const drawer = variant === 'drawer'
  const sections: NavSectionId[] = showSamples ? ['samples', 'projects', 'analyses'] : ['projects', 'analyses']

  return (
    <nav
      className={'panel scroll leftnav' + (drawer ? ' in-drawer' : '')}
      aria-label="Samples and projects"
      style={{
        width: drawer ? '100%' : width,
        flex: '0 0 auto',
        minHeight: drawer ? '100%' : 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
        padding: '18px 14px',
        borderRight: drawer ? 0 : '1px solid var(--border)',
        background: 'var(--nav)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, paddingLeft: 2 }}>
          <button type="button" className="home-btn" onClick={onHome} title="Home" aria-label="GPRadar home">
            <LogoIcon size={32} />
          </button>
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15, minWidth: 0 }}>
            <button type="button" className="home-btn brand-name" onClick={onHome} tabIndex={-1} aria-hidden="true">
              GPRadar
            </button>
            <a href={LINKS.github} target="_blank" rel="noopener noreferrer" className="quiet-link" style={{ fontSize: 12 }}>
              by <GithubIcon /> hectorvh
            </a>
          </div>
        </div>
        {drawer ? (
          <button type="button" className="btn ghost icon" aria-label="Close menu" title="Close menu" onClick={onHide}>
            <CloseIcon />
          </button>
        ) : (
          <button type="button" className="btn ghost icon" aria-label="Hide side menu" title="Hide side menu" onClick={onHide}>
            <PanelLeftIcon />
          </button>
        )}
      </div>

      <button type="button" className="btn" style={{ justifyContent: 'flex-start' }} onClick={p.onNewAnalysis}>
        <PlusIcon />
        New analysis
      </button>

      {showSamples && sampleSearchShown(p.samples) && <SampleSearch id="psearch" value={query} onChange={setQuery} />}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
        {sections.map((id) => (
          <Section key={id} id={id} open={open[id]} onToggle={toggle(id)} p={p} query={query} />
        ))}
      </div>

      <aside role="note" className="note" style={{ flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <WarnIcon />
          <p style={{ margin: 0 }}>
            <strong>Research prototype.</strong> Detections can be missed or wrong. In tests it found about 90% of buried utilities and 50%
            of voids*
          </p>
        </div>
        <button
          type="button"
          className="linkbtn"
          aria-expanded={moreOpen}
          aria-controls="limits-more"
          onClick={() => setMoreOpen((o) => !o)}
          style={{ alignSelf: 'flex-start', marginLeft: 26 }}
        >
          {moreOpen ? 'Less' : 'Limitations'} <ChevronIcon open={moreOpen} />
        </button>
        {moreOpen && (
          <p id="limits-more" style={{ margin: '0 0 0 26px' }}>
            * Locked test set of 83 real scans from the Mendeley dataset (Mojahid et al. 2025), confidence ≥ 0.25, IoU 0.5: recall 0.90 for
            utilities and 0.51 for voids, about 0.55 false boxes per scan (mean of three training seeds); mAP@0.5 of the shipped model 0.79.
            The model was trained on real Mendeley scans only, so accuracy drops on data unlike them (other antennas, soils, processing),
            and depths assume a single constant velocity. Verify results independently.
          </p>
        )}
      </aside>

      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <button type="button" className="btn ghost signin-min" onClick={onSignIn} aria-haspopup="dialog">
          <UserIcon />
          Sign in
        </button>
        <button
          type="button"
          className="btn ghost icon signin-min"
          onClick={onSettings}
          aria-haspopup="dialog"
          aria-label="Settings"
          title="Settings"
        >
          <GearIcon />
        </button>
      </div>
    </nav>
  )
}
