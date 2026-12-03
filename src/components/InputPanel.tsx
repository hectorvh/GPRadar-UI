import { useId, useState, type ReactNode } from 'react'
import type { RunState } from '../hooks/useRun'
import { duration, shortRev } from '../lib/format'
import type { MetaStrings, PairField, ShownMeta } from '../lib/metadata'
import { sourceKind, type Source } from '../lib/source'
import type { InputKind, MetadataField, Mode, OutputChoice } from '../lib/types'
import { MetadataForm } from './MetadataForm'
import { ModeToggle } from './ModeToggle'
import { StepsSlot } from './StepChecklist'
import type { RunSteps } from '../lib/runSteps'
import { RunButtons } from './RunButtons'
import { ChevronIcon } from './icons'

interface SetupProps {
  /** The chosen input (step 1 lives in the main column); used for mode warnings and Run info. */
  source: Source | null
  mode: Mode
  onMode: (m: Mode) => void
  /** Modes switched on in Settings. */
  modes: Record<Mode, boolean>
  metaOpen: boolean
  onToggleMeta: () => void
  meta: MetaStrings
  onMeta: (f: MetadataField, v: string) => void
  metaErrors: Partial<Record<MetadataField, string>>
  /** API 2.0 fields (εr / velocity switch, antenna offset) and the selected sample's note. */
  metaOptions: { extended: boolean; pair: PairField; onPair: (p: PairField) => void; note: string | null }
  run: RunState
  /** Run processing / Run detection (single analysis). */
  steps: RunSteps
  modelRevision: string | null
  /** The shown result's metadata: prefilled values and their source badges. */
  shownMeta: ShownMeta | null
  /**
   * The shown run, for a reset icon on each setting that differs.
   * Null when no result is on screen.
   */
  shownRun?: { mode: Mode; meta: MetaStrings; pair: PairField } | null
  /**
   * Depth and migration, and pipe estimation. Off until a run reveals them.
   * A project batch does not show them (the server default stands).
   */
  outputs?: OutputChoice
  onOutputs?: (next: OutputChoice) => void
  /** False on API 1.1: migration is not sent. Depth still follows the checkbox. */
  migrateApi?: boolean
  /** Set in a project's New analysis: several B-scans, one setup for all. */
  batch?: {
    count: number
    /** Kind shared by every selected B-scan, or null when they are mixed. */
    kind: InputKind | null
    canRun: boolean
    onRun: () => void
  } | null
}

interface Props extends SetupProps {
  width: number
  /** Set in the project window: the setup applies to the next B-scans added to the project. */
  project?: { onAdd: () => void } | null
}

const row = { display: 'flex', justifyContent: 'space-between', gap: 8 } as const

/** Right column on desktop and tablet. On phones the same fields sit in the bottom sheet (SetupFields). */
export function InputPanel({ width, project, ...p }: Props) {
  return (
    <aside
      className="panel scroll inputpanel"
      aria-label="Processing and metadata"
      style={{
        width,
        flex: '0 0 auto',
        minHeight: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
        padding: 'var(--panel-top) var(--panel-x) var(--panel-y)',
        background: 'var(--side)',
        borderLeft: '1px solid var(--border)',
      }}
    >
      {project ? <ProjectSetup {...p} onAdd={project.onAdd} /> : <SetupFields {...p} />}
    </aside>
  )
}

/** Project window: the processing and metadata used for the next B-scans added to the project. */
function ProjectSetup(p: SetupProps & { onAdd: () => void }) {
  const [open, setOpen] = useState(true)
  const regionId = useId()
  return (
    <>
      <ProcessingSection open={open} onToggle={() => setOpen((o) => !o)} regionId={regionId}>
        <ModeToggle mode={p.mode} onMode={p.onMode} kind={null} modes={p.modes} />
        <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>Applies to the next B-scans you add to this project</p>
      </ProcessingSection>
      <MetadataForm
        open={p.metaOpen}
        onToggle={p.onToggleMeta}
        values={p.meta}
        onChange={p.onMeta}
        errors={p.metaErrors}
        shown={null}
        {...p.metaOptions}
        note={null}
      />
      <button type="button" className="btn primary" style={{ minHeight: 44, fontSize: 15 }} onClick={p.onAdd}>
        Add B-scans
      </button>
    </>
  )
}

/** Collapsible "2 · Processing". Open by default. The chevron is the only marker. */
function ProcessingSection({
  open,
  onToggle,
  regionId,
  children,
}: {
  open: boolean
  onToggle: () => void
  regionId: string
  children: ReactNode
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <button type="button" className="sec-toggle" aria-expanded={open} aria-controls={regionId} onClick={onToggle}>
        <span className="sec-title">2 · Processing</span>
        <span className="sec-chevron">
          <ChevronIcon open={open} />
        </span>
      </button>
      {open && (
        <div id={regionId} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {children}
        </div>
      )}
    </div>
  )
}

const hintStyle = { display: 'block', marginTop: 2, fontSize: 12, fontWeight: 400, color: 'var(--muted)' } as const

/** Depth and migration, and pipe estimation. After the metadata, before Run info. */
function OutputsSection(p: SetupProps & { kind: InputKind | null }) {
  const outputs = p.outputs ?? { depth: false, pipes: false }
  const kind = p.kind ?? p.run.result?.input.kind ?? null
  const imageDetector = p.mode === 'detector' && kind === 'image'
  const oldApi = p.migrateApi === false
  const set = (patch: Partial<OutputChoice>) => p.onOutputs?.({ ...outputs, ...patch })
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <p className="sec-title">Outputs</p>
      <label className="check">
        <input type="checkbox" checked={outputs.depth} onChange={(e) => set({ depth: e.target.checked })} />
        <span>
          Depth and migration
          <span style={hintStyle}>Depth axis and migrated image; needs the time window, εr and trace spacing</span>
          {imageDetector && <span style={hintStyle}>Images are not migrated in detector mode: depth only</span>}
          {oldApi && !imageDetector && <span style={hintStyle}>migration needs API 2.0: depth only</span>}
        </span>
      </label>
      <label className="check">
        <input type="checkbox" checked={outputs.pipes} onChange={(e) => set({ pipes: e.target.checked })} />
        <span>
          Pipe estimation
          <span style={hintStyle}>Circle fit per detection: position, top depth, radius</span>
        </span>
      </label>
    </div>
  )
}

/** Steps 2 and 3, Run info, and the Run buttons pinned to the bottom of the panel or sheet. */
export function SetupFields(p: SetupProps) {
  const kind = sourceKind(p.source)
  const result = p.run.result
  const [open, setOpen] = useState(true)
  const regionId = useId()

  return (
    <>
      <ProcessingSection open={open} onToggle={() => setOpen((o) => !o)} regionId={regionId}>
        <ModeToggle mode={p.mode} onMode={p.onMode} kind={p.batch ? p.batch.kind : kind} modes={p.modes} />
        {p.batch && (
          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
            Applies to every selected B-scan{p.batch.kind === null && p.batch.count > 1 ? ' (they mix images and raw records)' : ''}
          </p>
        )}
        {/* One analysis only. A project batch still uses the server's default steps. */}
        {!p.batch && <StepsSlot />}
      </ProcessingSection>

      <MetadataForm
        open={p.metaOpen}
        onToggle={p.onToggleMeta}
        values={p.meta}
        onChange={p.onMeta}
        errors={p.metaErrors}
        shown={p.shownMeta}
        run={p.shownRun ? { strings: p.shownRun.meta, pair: p.shownRun.pair } : null}
        {...p.metaOptions}
      />

      {!p.batch && <OutputsSection {...p} kind={kind} />}

      {p.batch && (
        <button
          type="button"
          className="btn primary"
          style={{ minHeight: 44, fontSize: 15 }}
          disabled={!p.batch.canRun}
          onClick={p.batch.onRun}
        >
          Run {p.batch.count || ''} B-scan{p.batch.count === 1 ? '' : 's'}
        </button>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 12, borderTop: '1px solid var(--border)', fontSize: 12 }}>
        <p className="sec-title">Run info</p>
        <div style={row}>
          <span style={{ color: 'var(--muted)' }}>Mode</span>
          <span>{(result?.mode ?? p.mode) === 'full' ? 'Full pipeline' : 'Detector only'}</span>
        </div>
        <div style={row}>
          <span style={{ color: 'var(--muted)' }}>Model</span>
          <span className="mono" title={result?.model.revision ?? p.modelRevision ?? undefined}>
            YOLO · {shortRev(result?.model.revision ?? p.modelRevision)}
          </span>
        </div>
        <div style={row}>
          <span style={{ color: 'var(--muted)' }}>Source</span>
          <span style={{ textAlign: 'right' }}>{!p.source ? '—' : p.source.type === 'sample' ? 'Bundled sample' : 'Upload'}</span>
        </div>
        {result && (
          <div style={row}>
            <span style={{ color: 'var(--muted)' }}>Time</span>
            <span className="mono">{duration(result.timings_ms.total)}</span>
          </div>
        )}
      </div>

      {/* Last in the panel and pinned to its bottom while the rest scrolls (.run-footer). */}
      {!p.batch && (
        <div className="run-footer" style={{ marginTop: 'auto' }}>
          <RunButtons steps={p.steps} run={p.run} />
        </div>
      )}
    </>
  )
}
