import { LINKS } from '../lib/links'
import { Dialog } from './Dialog'
import { LogoIcon, WarnIcon } from './icons'

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const

/**
 * About, licences, data credits and the prototype's limits (the same note the side menu has;
 * phones have no side menu). Opened from the info button in the top bar.
 */
export function InfoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="About GPRadar" width={480} fullOnPhone>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <LogoIcon size={40} />
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          Research prototype that detects hyperbolas (buried pipes, cables, voids) in ground-penetrating radar B-scans with a YOLO model.
        </p>
      </div>
      <div className="info-block">
        <p>
          GPRadar is open source ·{' '}
          <a href={LINKS.uiLicense} {...ext}>
            License (MIT)
          </a>{' '}
          ·{' '}
          <a href={LINKS.api} {...ext}>
            API source (AGPL-3.0)
          </a>
        </p>
        <p style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <a href={LINKS.gpradar} {...ext}>
            GitHub repository
          </a>
          <a href={LINKS.model} {...ext}>
            Model (Hugging Face)
          </a>
          <a href={LINKS.readme} {...ext}>
            Project README
          </a>
          {LINKS.linkedin && (
            <a href={LINKS.linkedin} {...ext}>
              LinkedIn
            </a>
          )}
        </p>
      </div>
      <div className="info-block">
        <p className="sec-title">Data</p>
        <p>
          Real-scan samples: Mojahid et al. (2025), Mendeley Data,{' '}
          <a href={LINKS.dataset} {...ext}>
            DOI 10.17632/ww7fd9t325.1
          </a>
          , CC BY 4.0. Synthetic samples simulated with gprMax (Warren et al. 2016).
        </p>
      </div>
      <section className="info-block" aria-labelledby="info-limits">
        <p className="sec-title" id="info-limits">
          Research prototype
        </p>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <WarnIcon />
          <p style={{ margin: 0 }}>
            <strong>Research prototype.</strong> Detections can be missed or wrong. In tests it found about 90% of buried utilities and 50% of
            voids*
          </p>
        </div>
        <p className="sec-title">Limitations</p>
        <p>
          * Locked test set of 83 real scans from the Mendeley dataset (Mojahid et al. 2025), confidence ≥ 0.25, IoU 0.5: recall 0.90 for
          utilities and 0.51 for voids, about 0.55 false boxes per scan (mean of three training seeds); mAP@0.5 of the shipped model 0.79.
          The model was trained on real Mendeley scans only, so accuracy drops on data unlike them (other antennas, soils, processing), and
          depths assume a single constant velocity. Verify results independently.
        </p>
      </section>
    </Dialog>
  )
}
