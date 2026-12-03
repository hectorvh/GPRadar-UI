import type { Theme } from '../hooks/useTheme'
import type { Breakpoint } from '../lib/breakpoints'
import { EditableTitle } from './EditableTitle'
import { ChevronIcon, FullscreenIcon, GearIcon, InfoIcon, LogoIcon, MenuIcon, MoonIcon, PanelLeftIcon, PanelRightIcon, SunIcon } from './icons'

interface Props {
  /**
   * Phone: title, info, theme and Settings (the bottom nav replaces the side menu). Tablet: menu
   * (drawer), title, info, theme and the setup panel toggle. Desktop: as before.
   */
  layout: Breakpoint
  title: string
  /** Home: no title, chip or title menu (the page is not a project or an analysis). */
  bare?: boolean
  /** Parent project shown before the title as "Project / title" (click opens it). */
  crumb?: { label: string; onClick: () => void } | null
  /** False for titles that are not names (e.g. "New analysis" in a project). */
  editable?: boolean
  /** True when the title is a name the user typed. */
  customTitle: boolean
  onRename: (name: string | null) => void
  renaming: boolean
  onRenamingChange: (v: boolean) => void
  /** Set when the analysis is a saved project: shows the ⌄ options button next to the title. */
  onProjectMenu: ((anchor: HTMLElement) => void) | null
  projectMenuOpen: boolean
  onInfo: () => void
  kindLabel: string
  theme: Theme
  onToggleTheme: () => void
  leftOpen: boolean
  rightOpen: boolean
  /** False when there is no right panel to show (project window, results on screen). */
  rightAvailable?: boolean
  onToggleLeft: () => void
  onToggleRight: () => void
  /** Tablets: opens the side-menu drawer. */
  onOpenDrawer: () => void
  /** Phones: opens Settings (on tablet and desktop it is in the side menu). */
  onSettings?: () => void
  /**
   * Puts the central view (stage tabs and viewer) in full screen. Null: no button (no view
   * on screen, or no Fullscreen API for elements). The top bar is hidden while it is on.
   */
  onFullscreen?: (() => void) | null
}

export function TopBar({
  layout,
  title,
  bare = false,
  crumb = null,
  editable = true,
  customTitle,
  onRename,
  renaming,
  onRenamingChange,
  onProjectMenu,
  projectMenuOpen,
  onInfo,
  kindLabel,
  theme,
  onToggleTheme,
  leftOpen,
  rightOpen,
  rightAvailable = true,
  onToggleLeft,
  onToggleRight,
  onOpenDrawer,
  onSettings,
  onFullscreen = null,
}: Props) {
  const dark = theme === 'dark'
  const phone = layout === 'phone'
  const compact = layout !== 'desktop'

  const titleArea = bare ? (
    <div className="topbar-title" style={{ flex: 1, minWidth: 0 }}>
      {phone ? (
        // Phones have no side menu with the logo: the bar shows it on Home and the list pages.
        <h1 className="topbar-brand">
          <LogoIcon size={26} />
          GPRadar
        </h1>
      ) : (
        <h1 className="sr">GPRadar</h1>
      )}
    </div>
  ) : (
    <div className="topbar-title" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
      {crumb && (
        <>
          <button type="button" className="crumb" onClick={crumb.onClick} title={`Open project ${crumb.label}`}>
            {crumb.label}
          </button>
          <span className="crumb-sep" aria-hidden="true">
            /
          </span>
        </>
      )}
      {editable ? (
        <EditableTitle value={title} custom={customTitle} onChange={onRename} editing={renaming} onEditingChange={onRenamingChange} />
      ) : (
        <h1 style={{ margin: 0, minWidth: 0, fontSize: 16, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {title}
        </h1>
      )}
      {onProjectMenu && !renaming && (
        <button
          type="button"
          className="btn ghost icon title-menu"
          aria-label="Project options"
          aria-haspopup="menu"
          aria-expanded={projectMenuOpen}
          title="Project options"
          onClick={(e) => onProjectMenu(e.currentTarget)}
        >
          <ChevronIcon open={projectMenuOpen} />
        </button>
      )}
      {!compact && <span className="chip">{kindLabel}</span>}
    </div>
  )

  const infoButton = (
    <button type="button" className="btn ghost icon" aria-label="About GPRadar" aria-haspopup="dialog" title="About, licences and data" onClick={onInfo}>
      <InfoIcon />
    </button>
  )

  const menuButton = (
    <button type="button" className="btn ghost icon" aria-label="Open menu" title="Open menu" aria-haspopup="dialog" onClick={onOpenDrawer}>
      <MenuIcon />
    </button>
  )

  const fullscreenButton = onFullscreen && (
    <button type="button" className="btn ghost icon" aria-label="Full screen" title="Full screen (Esc to leave)" onClick={onFullscreen}>
      <FullscreenIcon />
    </button>
  )

  const rightToggle = rightAvailable && (
    <button
      type="button"
      className="btn ghost icon"
      aria-label={rightOpen ? 'Hide setup panel' : 'Show setup panel'}
      title={rightOpen ? 'Hide setup panel' : 'Show setup panel'}
      onClick={onToggleRight}
    >
      <PanelRightIcon />
    </button>
  )

  if (compact) {
    return (
      <header className="topbar topbar-compact">
        {!phone && menuButton}
        {titleArea}
        {infoButton}
        <button
          type="button"
          className="btn ghost icon"
          aria-pressed={dark}
          onClick={onToggleTheme}
          aria-label="Dark mode"
          title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {dark ? <SunIcon /> : <MoonIcon />}
        </button>
        {phone && onSettings && (
          <button type="button" className="btn ghost icon" aria-label="Settings" title="Settings" aria-haspopup="dialog" onClick={onSettings}>
            <GearIcon />
          </button>
        )}
        {fullscreenButton}
        {!phone && rightToggle}
      </header>
    )
  }

  return (
    <header
      className="topbar"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
        minHeight: 64,
        padding: '10px var(--page-x)',
        borderBottom: '1px solid var(--border)',
      }}
    >
      {!leftOpen && (
        <>
          <button type="button" className="btn ghost icon" aria-label="Show side menu" title="Show side menu" onClick={onToggleLeft}>
            <PanelLeftIcon />
          </button>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700 }} aria-label="GPRadar">
            <LogoIcon size={26} />
            <span aria-hidden="true">GPRadar</span>
          </span>
        </>
      )}
      {titleArea}
      {infoButton}
      <button
        type="button"
        className="btn ghost"
        aria-pressed={dark}
        onClick={onToggleTheme}
        aria-label="Dark mode"
        title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        <span style={{ display: 'inline-flex' }}>
          <MoonIcon />
        </span>
        <span
          style={{
            display: 'inline-flex',
            width: 34,
            height: 20,
            borderRadius: 999,
            background: 'var(--border)',
            padding: 2,
            justifyContent: dark ? 'flex-end' : 'flex-start',
          }}
        >
          <span style={{ width: 16, height: 16, borderRadius: 999, background: 'var(--accent)' }} />
        </span>
      </button>
      {fullscreenButton}
      {rightToggle}
    </header>
  )
}
