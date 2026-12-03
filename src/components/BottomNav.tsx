import type { ReactNode } from 'react'
import { AnalysisIcon, HomeIcon, ProjectIcon, SampleIcon } from './icons'

export type NavItemId = 'home' | 'samples' | 'projects' | 'analyses'

interface Props {
  /** The item of the screen on view (see App: Home, a list page, or what is open). */
  active: NavItemId
  /** Settings → View samples: off hides the Samples item. */
  showSamples: boolean
  onSelect: (id: NavItemId) => void
}

const ICON = 24

const ITEMS: { id: NavItemId; label: string; icon: ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <HomeIcon size={ICON} /> },
  { id: 'samples', label: 'Samples', icon: <SampleIcon size={ICON} color="currentColor" /> },
  { id: 'projects', label: 'Projects', icon: <ProjectIcon size={ICON} color="currentColor" /> },
  { id: 'analyses', label: 'Analyses', icon: <AnalysisIcon size={ICON} color="currentColor" /> },
]

/**
 * Phones: the main navigation, a floating pill at the bottom of the screen (instead of the
 * side menu drawer). Home, Samples, Projects and Analyses, each an icon over its label.
 */
export function BottomNav({ active, showSamples, onSelect }: Props) {
  const items = ITEMS.filter((i) => showSamples || i.id !== 'samples')
  return (
    <nav className="bottom-nav" aria-label="Main">
      {items.map((i) => {
        const on = i.id === active
        return (
          <button
            key={i.id}
            type="button"
            className={'bnav-item' + (on ? ' on' : '')}
            aria-current={on ? 'page' : undefined}
            onClick={() => onSelect(i.id)}
          >
            {i.icon}
            <span className="bnav-label">{i.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
