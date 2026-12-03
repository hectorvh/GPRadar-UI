import { useState, type DragEvent } from 'react'
import type { SamplesState } from '../hooks/useBackend'
import type { Sample } from '../lib/types'
import { SHOW_MPHIL_BANNER } from '../lib/mphil'
import { PrototypeBanner } from './MphilIntro'
import { SampleCards } from './SampleCards'

interface Props {
  /** Settings → View samples. */
  showSamples: boolean
  samples: SamplesState
  onPickSample: (s: Sample) => void
  /** A file dropped anywhere on Home starts an analysis with it. */
  onFile: (f: File) => void
  /** Desktop and tablet: the title, intro and steps sit in the right panel (HomePanel), not here. */
  infoInPanel: boolean
  /** The detector server is still waking up: samples are not loaded yet. */
  waking: boolean
}

const STEPS = [
  ['Choose a scan', 'Run a bundled sample, or upload a PNG / JPG B-scan or a gprMax .out / .h5 file'],
  ['Process and detect', 'Raw records get time-zero, dewow, background removal and gain before the YOLO detector'],
  ['Review and export', 'Filter by confidence, inspect apex time and depth, and export CSV or an annotated PNG'],
] as const

/** Home: what the tool is, an example result, how it works, and the samples. No analysis controls here. */
export function EmptyState({ showSamples, samples, onPickSample, onFile, infoInPanel, waking }: Props) {
  const [over, setOver] = useState(false)

  const onDragOver = (e: DragEvent) => {
    if (!Array.from(e.dataTransfer.types).includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    setOver(true)
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    const f = e.dataTransfer.files?.[0]
    if (f) onFile(f)
  }

  return (
    <>
      {SHOW_MPHIL_BANNER && <PrototypeBanner />}
      <section
        aria-label="Home"
        className={'empty' + (over ? ' over' : '')}
        onDragOver={onDragOver}
        onDragEnter={onDragOver}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
        }}
        onDrop={onDrop}
      >
        {!infoInPanel && <HomeIntro showSamples={showSamples} />}

        <figure className="home-figure">
          <img
            src="/home-detections.png"
            width={1080}
            height={288}
            alt="Four real GPR B-scans with green hand-labelled boxes and red model detections around hyperbolas, with confidences 0.39 to 0.62."
          />
          <figcaption>
            Hand labels (green) and GPRadar detections (red, with confidence) on Mendeley train scans. Figure from the{' '}
            <a href="https://github.com/hectorvh/GPRadar/blob/main/figures/demo/mendeley_detections.png" target="_blank" rel="noopener noreferrer">
              GPRadar repository
            </a>
            ; data Mojahid et al. (2025), CC BY 4.0.
          </figcaption>
        </figure>

        {!infoInPanel && <HomeSteps />}

        {showSamples && <SampleCards label="Try a sample" samples={samples} onPickSample={onPickSample} waking={waking} />}
      </section>
    </>
  )
}

/** Title and intro of Home. */
export function HomeIntro({ showSamples }: { showSamples: boolean }) {
  return (
    <div className="home-intro">
      <h2 id="empty-title" style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.015em', lineHeight: 1.2 }}>
        Detect buried objects in GPR scans
      </h2>
      <p style={{ color: 'var(--muted)', maxWidth: 560 }}>
        GPRadar finds the hyperbolas that buried objects leave in ground-penetrating radar profiles, with a YOLO model trained on real GPR scans.{' '}
        {showSamples ? 'Run a sample, or use New analysis for your own scan.' : 'Use New analysis to run your own scan.'}
      </p>
    </div>
  )
}

/** The three steps of an analysis. */
export function HomeSteps() {
  return (
    <ol className="steps">
      {STEPS.map(([title, text], i) => (
        <li key={title}>
          <span className="step-n" aria-hidden="true">
            {i + 1}
          </span>
          <span>
            <strong style={{ display: 'block', fontWeight: 600 }}>{title}</strong>
            <span style={{ color: 'var(--muted)', fontSize: 13 }}>{text}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}
