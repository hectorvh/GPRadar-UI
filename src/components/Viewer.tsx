import { useEffect, useState } from 'react'
import { useBreakpoint } from '../hooks/useBreakpoint'
import { revealElement } from '../lib/scroll'
import { THRESHOLD_MAX, THRESHOLD_MIN, THRESHOLD_STEP, parseThreshold, shownLabel } from '../lib/detections'
import { AXIS_LABEL, depthFrameStyle, fixed } from '../lib/format'
import type { Detection, Mode, RunResponse } from '../lib/types'
import { Axes } from './Axes'
import { BoxOverlay } from './BoxOverlay'
import { DepthFrame, DepthTools } from './DepthView'
import { MigrationTools, MigrationView, migrationTabTitle } from './MigrationView'
import { STAGE_TAB_ID, StageTabs, type Stage } from './StageTabs'

interface Props {
  result: RunResponse | null
  mode: Mode
  /** Pipeline stage shown (tabs above the image). */
  stage: Stage
  onStage: (s: Stage) => void
  threshold: number
  onThreshold: (t: number) => void
  shown: Detection[]
  selectedId: number | null
  /** Set when the selection came from the table: scroll the box into view. */
  scrollToId: number | null
  onSelect: (id: number) => void
  placeholder: string
  /** A run is in progress: animate the placeholder. */
  busy: boolean
  /** Set when an input is chosen but not run yet: shows a Run button in the placeholder. */
  onRun: (() => void) | null
  canRun: boolean
  /** False after Run processing and before Run detection: no boxes, Detections tab disabled. */
  detected?: boolean
  /** False hides Depth and Migration. Omit to show them. */
  showDepth?: boolean
  /** False hides Pipe location. Omit to show it. */
  showPipes?: boolean
}

/** Profiles wider than this (width / height) scroll sideways on phones instead of shrinking to a strip. */
const WIDE = 2
/** Image height on phones when a wide profile scrolls sideways. */
const SCROLL_H = 'min(50dvh, 360px)'

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/
const dataUrl = (b64: string | null | undefined) => (b64 && BASE64.test(b64) ? `data:image/png;base64,${b64}` : null)

/** Stages the viewer draws itself. Pipe location is drawn by the page, not here. */
const SHOWN: Stage[] = ['input', 'preprocessing', 'detections', 'migration', 'depth']

const ALT: Partial<Record<Stage, string>> = {
  input: 'Input B-scan radargram as uploaded',
  preprocessing: 'Preprocessed B-scan radargram',
  detections: 'Processed B-scan radargram with detection boxes',
  depth: 'Processed B-scan radargram with a depth axis',
  migration: 'Migrated B-scan radargram with a depth axis',
}

export function Viewer(p: Props) {
  const { result } = p
  const raw = dataUrl(result?.images.raw_png)
  const processed = dataUrl(result?.images.processed_png)
  // Preprocessing only runs in full mode; in detector mode processed_png is the input image itself.
  const mode = result?.mode ?? p.mode
  const preprocessing = mode === 'full'
  const detected = p.detected ?? true
  const hasDepth = !!result?.axes.depth
  const migrated = dataUrl(result?.images.migrated_png)
  const hasMigrated = !!migrated
  const showDepth = p.showDepth !== false
  const showPipes = p.showPipes !== false
  const fallback: Stage = detected ? 'detections' : preprocessing ? 'preprocessing' : 'input'
  const stage: Stage =
    !SHOWN.includes(p.stage) ||
    (p.stage === 'preprocessing' && !preprocessing) ||
    (p.stage === 'detections' && !detected) ||
    ((p.stage === 'depth' || p.stage === 'migration') && !showDepth) ||
    (p.stage === 'depth' && !hasDepth) ||
    (p.stage === 'migration' && !hasMigrated)
      ? fallback
      : p.stage
  const inputImage = raw ?? (mode === 'detector' ? processed : null)
  const src = stage === 'input' ? inputImage : processed
  const detections = stage === 'detections'
  const total = result?.detections.length ?? 0
  const w = result?.input.width_px ?? 2
  const h = result?.input.height_px ?? 1
  const phone = useBreakpoint() === 'phone'
  const [fit, setFit] = useState(false)
  // 1:1 and the detection boxes are choices for this result. A new run starts again:
  // 1:1 on when the x axis is metres, boxes off.
  const runId = result?.run_id ?? ''
  const [depthChoice, setDepthChoice] = useState<{ id: string; equal: boolean; boxes: boolean } | null>(null)
  const metres = result?.axes.x.unit === 'm'
  const equalScale = depthChoice?.id === runId ? depthChoice.equal : !!metres
  const showBoxes = depthChoice?.id === runId ? depthChoice.boxes : false
  const setEqualScale = (equal: boolean) => setDepthChoice({ id: runId, equal, boxes: showBoxes })
  const setShowBoxes = (boxes: boolean) => setDepthChoice({ id: runId, equal: equalScale, boxes })
  // Migration starts again on each run: 1:1 on when the x axis is metres, both overlays on.
  const [migChoice, setMigChoice] = useState<{ id: string; equal: boolean; boxes: boolean; tops: boolean } | null>(null)
  const migEqual = migChoice?.id === runId ? migChoice.equal : !!metres
  const migBoxes = migChoice?.id === runId ? migChoice.boxes : true
  const migTops = migChoice?.id === runId ? migChoice.tops : true
  const setMig = (patch: Partial<{ equal: boolean; boxes: boolean; tops: boolean }>) =>
    setMigChoice({ id: runId, equal: migEqual, boxes: migBoxes, tops: migTops, ...patch })
  const wide = !!result && w / h > WIDE
  const depthLayout = stage === 'depth' && result?.axes.depth ? depthFrameStyle(result.axes, equalScale, w, h) : null
  const migLayout = stage === 'migration' && result?.axes.depth ? depthFrameStyle(result.axes, migEqual, w, h) : null
  const scrollWide = (depthLayout ?? migLayout)?.scroll ? true : phone && wide && !fit

  useEffect(() => {
    if (p.scrollToId != null) revealElement(document.getElementById(`det-box-${p.scrollToId}`))
  }, [p.scrollToId])

  const axes = result?.axes
  const velocity = result?.metadata.velocity_m_ns

  const label = (
    <label htmlFor="thr" style={{ fontSize: 13, color: 'var(--muted)' }}>
      Confidence ≥
    </label>
  )
  const slider = (
    <input
      id="thr"
      type="range"
      min={THRESHOLD_MIN}
      max={THRESHOLD_MAX}
      step={THRESHOLD_STEP}
      value={p.threshold}
      aria-valuetext={p.threshold.toFixed(2)}
      onChange={(e) => p.onThreshold(parseThreshold(e.target.value))}
    />
  )
  const value = (
    <span className="mono" style={{ fontSize: 13, width: 36 }}>
      {p.threshold.toFixed(2)}
    </span>
  )
  const chip = (
    <span className="chip" aria-live="polite">
      {shownLabel(p.shown.length, total)}
    </span>
  )

  // Desktop: at most 62 % of the viewport high at the native aspect ratio. Phones, wide
  // profile: a fixed height and the full width, inside a sideways scroller.
  const frameWidth = scrollWide ? `calc(${SCROLL_H} * ${w / h})` : `min(100%, calc(62vh * ${w / h}))`

  return (
    <section
      id="viewer"
      className="viewer"
      aria-label="Radargram viewer"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12 }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          padding: '6px 16px',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <StageTabs
          stage={stage}
          onStage={p.onStage}
          preprocessing={preprocessing}
          detections={detected}
          depth={hasDepth}
          migration={hasMigrated}
          migrationReason={migrationTabTitle(result) ?? undefined}
          showDepth={showDepth}
          showMigration={showDepth}
          showPipes={showPipes}
          controls="radargram"
        />
        {!phone && stage === 'depth' && (
          <DepthTools equalScale={equalScale} onEqualScale={setEqualScale} metres={!!metres} showBoxes={showBoxes} onShowBoxes={setShowBoxes} />
        )}
        {!phone && stage === 'migration' && (
          <MigrationTools
            equalScale={migEqual}
            onEqualScale={(equal) => setMig({ equal })}
            metres={!!metres}
            showBoxes={migBoxes}
            onShowBoxes={(boxes) => setMig({ boxes })}
            showTops={migTops && showPipes}
            onShowTops={(tops) => setMig({ tops })}
          />
        )}
        {!phone && detections && (
          <div className="viewer-tools" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {label}
            {slider}
            {value}
            {chip}
          </div>
        )}
      </div>

      <figure
        id="radargram"
        role="tabpanel"
        aria-labelledby={STAGE_TAB_ID + stage}
        className="radargram"
        style={{ margin: 0, padding: phone ? (scrollWide ? '8px 8px 8px' : '8px 36px 8px') : '16px 56px 40px 56px', position: 'relative' }}
      >
        {stage === 'migration' && result && axes ? (
          <MigrationView
            src={migrated}
            axes={axes}
            phone={phone}
            equalScale={migEqual}
            showBoxes={migBoxes}
            showTops={migTops && showPipes}
            detections={p.shown}
            selectedId={p.selectedId}
            onSelect={p.onSelect}
            widthPx={w}
            heightPx={h}
            velocity_m_ns={axes.depth?.velocity_m_ns ?? result.metadata.velocity_m_ns?.value ?? null}
            missing="The migrated image was not returned for this run"
          />
        ) : stage === 'depth' && axes?.depth ? (
          <DepthFrame
            src={processed}
            alt={`${ALT.depth}, ${w} × ${h} px`}
            axes={axes}
            phone={phone}
            equalScale={equalScale}
            showBoxes={showBoxes}
            detections={p.shown}
            selectedId={p.selectedId}
            onSelect={p.onSelect}
            widthPx={w}
            heightPx={h}
            missing={result ? 'The processed image was not returned for this run' : p.placeholder}
          />
        ) : (
          <>
        <div className={scrollWide ? 'rg-scroll scroll' : undefined}>
          <div style={{ position: 'relative', width: frameWidth, margin: scrollWide ? 0 : '0 auto', flex: '0 0 auto' }}>
            <div style={{ position: 'relative', aspectRatio: `${w} / ${h}`, borderRadius: 4, overflow: 'hidden', background: '#7d7d7d' }}>
              {src ? (
                <img
                  className="radargram-img"
                  src={src}
                  alt={`${ALT[stage]}, ${w} × ${h} px`}
                  draggable={false}
                />
              ) : (
                <div className="placeholder" role="status" style={{ flexDirection: 'column', gap: 12 }}>
                  {p.busy && <span className="spin" aria-hidden="true" style={{ width: 22, height: 22, color: 'var(--accent)' }} />}
                  <span>{result ? 'The input image was not returned for this run' : p.placeholder}</span>
                  {p.onRun && (
                    <button type="button" className="btn primary" onClick={p.onRun} disabled={!p.canRun}>
                      Run detection
                    </button>
                  )}
                </div>
              )}
            </div>
            {result && detections && <BoxOverlay detections={p.shown} selectedId={p.selectedId} onSelect={p.onSelect} />}
            {axes && <Axes axes={axes} compact={phone} />}
          </div>
        </div>
        <figcaption
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginTop: phone ? 22 : 26,
            fontSize: phone ? 11 : 12,
            color: 'var(--muted)',
          }}
        >
          {axes ? (
            <>
              <span>↕ {AXIS_LABEL[axes.y.unit]}</span>
              <span>→ {AXIS_LABEL[axes.x.unit]}</span>
              {axes.depth ? (
                <span>
                  Approx. depth (m) at v = {fixed(axes.depth.velocity_m_ns, 2)} m/ns{velocity ? `, ${velocity.source}` : ''} ↕
                </span>
              ) : (
                <span>No depth axis: time window unknown</span>
              )}
            </>
          ) : (
            <>
              <span>↕ Two-way time (ns)</span>
              <span>→ Distance (m)</span>
              <span>Approx. depth (m) ↕</span>
            </>
          )}
        </figcaption>
          </>
        )}
      </figure>
      {phone && stage === 'depth' && (
        <div className="viewer-tools-phone">
          <DepthTools equalScale={equalScale} onEqualScale={setEqualScale} metres={!!metres} showBoxes={showBoxes} onShowBoxes={setShowBoxes} />
        </div>
      )}
      {phone && stage === 'migration' && (
        <div className="viewer-tools-phone">
          <MigrationTools
            equalScale={migEqual}
            onEqualScale={(equal) => setMig({ equal })}
            metres={!!metres}
            showBoxes={migBoxes}
            onShowBoxes={(boxes) => setMig({ boxes })}
            showTops={migTops && showPipes}
            onShowTops={(tops) => setMig({ tops })}
          />
        </div>
      )}
      {phone && stage !== 'depth' && stage !== 'migration' && (detections || wide) && (
        <div className="viewer-tools-phone">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {detections && label}
            {detections && value}
            {wide && (
              <button
                type="button"
                className="btn sm"
                style={{ marginLeft: 'auto' }}
                aria-pressed={fit}
                title={fit ? 'Show the profile at full height (scroll sideways)' : 'Fit the whole profile to the screen width'}
                onClick={() => setFit((f) => !f)}
              >
                Fit
              </button>
            )}
          </div>
          {detections && slider}
          {detections && <div>{chip}</div>}
        </div>
      )}
    </section>
  )
}
