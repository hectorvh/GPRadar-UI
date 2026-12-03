import { LINKS } from '../lib/links'
import { Dialog } from './Dialog'
import { LogoIcon } from './icons'

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const

/** Open-source parts of the project, each with its licence. */
const PARTS: { label: string; href: string; license: string; licenseHref?: string }[] = [
  { label: 'Study pipeline', href: LINKS.gpradar, license: 'AGPL-3.0', licenseHref: LINKS.gpradarLicense },
  { label: 'Web app', href: LINKS.ui, license: 'MIT', licenseHref: LINKS.uiLicense },
  { label: 'API', href: LINKS.api, license: 'AGPL-3.0', licenseHref: LINKS.apiLicense },
  { label: 'Hugging Face', href: LINKS.model, license: 'AGPL-3.0' },
]

/** About, licences and data credits. Opened from the info button in the top bar. */
export function InfoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="About GPRadar" width={480} fullOnPhone>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <LogoIcon size={40} />
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          Upload a ground-penetrating radar (GPR) scan, and GPRadar marks the hyperbola-shaped echoes that buried
          pipes, cables and voids produce. The detection model is YOLO, trained on real GPR scans.
        </p>
      </div>

      <div className="info-block">
        {/* Same two columns as the list, so Documentation lines up with Web app and Hugging Face. */}
        <div className="info-links">
          <p className="sec-title">Open source</p>
          <a href={LINKS.docs} {...ext}>
            Documentation
          </a>
        </div>
        <ul className="info-links">
          {PARTS.map((p) => (
            <li key={p.label}>
              <a href={p.href} {...ext}>
                {p.label}
              </a>
              <span className="info-license">
                {p.licenseHref ? (
                  <a href={p.licenseHref} {...ext}>
                    {p.license}
                  </a>
                ) : (
                  p.license
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="info-block">
        <p className="sec-title">Data</p>
        <p>
          Real scans: Mojahid et al. (2025), Mendeley Data,{' '}
          <a href={LINKS.dataset} {...ext}>
            DOI 10.17632/ww7fd9t325.1
          </a>
          , CC BY 4.0.
        </p>
        <p>
          Simulated scans:{' '}
          <a href={LINKS.gprmax} {...ext}>
            gprMax
          </a>{' '}
          (Warren et al. 2016),{' '}
          <a href={LINKS.gprmaxPaper} {...ext}>
            DOI 10.1016/j.cpc.2016.08.020
          </a>
          .
        </p>
      </div>
    </Dialog>
  )
}
