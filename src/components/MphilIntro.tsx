import { LINKS } from '../lib/links'
import { TUD_LOGO, TUD_LOGO_MODE } from '../lib/mphil'
import { GithubIcon } from './icons'

/**
 * TU Dublin logo in the theme's mark colour; the stylesheet shows one of the two per theme
 * (display: none also keeps the other one out of the accessibility tree). In 'text' mode,
 * the name as text instead.
 */
function TudLogo() {
  if (TUD_LOGO_MODE === 'text') return <span className="tud-text">TU Dublin</span>
  const h = 52
  const w = Math.round((TUD_LOGO.width * h) / TUD_LOGO.height)
  return (
    <>
      <img className="tud-light" src={TUD_LOGO.light} alt="TU Dublin, Technological University Dublin" width={w} height={h} />
      <img className="tud-dark" src={TUD_LOGO.dark} alt="TU Dublin, Technological University Dublin" width={w} height={h} />
    </>
  )
}

/** Top strip of the home screen: says this is a prototype for the MPhil application. */
export function PrototypeBanner() {
  return (
    <div className="proto-banner">
      <span className="tud-logo">
        <TudLogo />
      </span>
      <span className="proto-text">
        <span className="proto-badge">Prototype</span>
        <span>
          Built by{' '}
          <a href={LINKS.github} target="_blank" rel="noopener noreferrer" className="quiet-link gh-inline">
            <GithubIcon /> hectorvh
          </a>{' '}
          for his application to the TU Dublin MPhil project <strong>“AGV with GPR Sensor Fusion to Detect Subsurface Anomalies”</strong>.
        </span>
      </span>
    </div>
  )
}
