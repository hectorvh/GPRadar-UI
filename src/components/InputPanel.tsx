import type { RunState } from '../hooks/useRun'
import { duration, shortRev } from '../lib/format'
import type { MetaStrings, PairField, ShownMeta } from '../lib/metadata'
import { sourceKind, type Source } from '../lib/source'
import type { InputKind, MetadataField, Mode } from '../lib/types'
import { MetadataForm } from './MetadataForm'
import { ModeToggle } from './ModeToggle'
import { StepsSlot } from './StepChecklist'
import type { RunSteps } from '../lib/runSteps'
import { RunButtons } from './RunButtons'
import { ResetSlot } from './icons'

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
  shownRun?: { mode: Mode; migrate: boolean; meta: MetaStrings; pair: PairField } | null
  /** Migrate after detection. On by default. A project batch does not show this. */
  migrate?: boolean
  onMigrate?: (on: boolean) => void
  /** False on API 1.1: the checkbox is disabled and the field is not sent. */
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
        minHeight: 0,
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
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="sec-title">2 · Processing</p>
        <ModeToggle mode={p.mode} onMode={p.onMode} kind={null} modes={p.modes} />
        <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>Applies to the next B-scans you add to this project</p>
      </div>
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

/** "Migrate after detection", under the step checklist. Off for a project batch. */
function MigrateChoice(p: SetupProps & { kind: InputKind | null }) {
  const kind = p.kind ?? p.run.result?.input.kind ?? null
  const imageDetector = p.mode === 'detector' && kind === 'image'
  const locked = p.migrateApi === false || imageDetector
  const hint = p.migrateApi === false ? 'migration needs API 2.0' : 'Images are not migrated in detector mode'
  const on = p.migrate !== false
  const shown = p.shownRun?.migrate
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={on}
            disabled={locked}
            onChange={(e) => p.onMigrate?.(e.target.checked)}
          />
          Migrate after detection
        </label>
        {shown != null && (
          <span style={{ marginLeft: 'auto' }}>
            <ResetSlot name="Migrate after detection" value={shown ? 'on' : 'off'} changed={on !== shown} onReset={() => p.onMigrate?.(shown)} />
          </span>
        )}
      </div>
      {locked && <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>{hint}</p>}
    </div>
  )
}

/** Steps 2 and 3, Run info, and the Run buttons pinned to the bottom of the panel or sheet. */
export function SetupFields(p: SetupProps) {
  const kind = sourceKind(p.source)
  const result = p.run.result

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="sec-title">2 · Processing</p>
        <ModeToggle mode={p.mode} onMode={p.onMode} kind={p.batch ? p.batch.kind : kind} modes={p.modes} shownMode={p.shownRun?.mode ?? null} />
        {p.batch && (
          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
            Applies to every selected B-scan{p.batch.kind === null && p.batch.count > 1 ? ' (they mix images and raw records)' : ''}
          </p>
        )}
        {/* One analysis only. A project batch still uses the server's default steps and migration. */}
        {!p.batch && <StepsSlot />}
        {!p.batch && <MigrateChoice {...p} kind={kind} />}
      </div>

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
        <div className="run-footer">
          <RunButtons steps={p.steps} run={p.run} />
        </div>
      )}
    </>
  )
}
