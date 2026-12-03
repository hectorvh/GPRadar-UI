import { createContext, useContext, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { useBreakpoint } from '../hooks/useBreakpoint'
import { StepsSlot } from './StepChecklist'

/**
 * Pipeline stages of a run, in tab order: Input, Preprocessing, Detections,
 * Migration, Depth, then Pipe location.
 */
export type Stage = 'input' | 'preprocessing' | 'detections' | 'migration' | 'depth' | 'pipes'

/** The tabs rendered in this phase, in pipeline order. */
const TABS: { stage: Stage; label: string }[] = [
  { stage: 'input', label: 'Input' },
  { stage: 'preprocessing', label: 'Preprocessing' },
  { stage: 'detections', label: 'Detections' },
  { stage: 'migration', label: 'Migration' },
  { stage: 'depth', label: 'Depth' },
  { stage: 'pipes', label: 'Pipe location' },
]

/**
 * Whether Pipe location can open, for the tab list inside the viewer. The viewer
 * does not take a pipes prop; App provides this so the tab still enables there.
 */
interface PipeTabState {
  enabled: boolean
  reason: string
}

const PipeTabContext = createContext<PipeTabState>({ enabled: false, reason: 'older API' })

export function PipeTabProvider({ enabled, reason, children }: { enabled: boolean; reason: string; children: ReactNode }) {
  return <PipeTabContext.Provider value={{ enabled, reason }}>{children}</PipeTabContext.Provider>
}

/** Whether Migration can open. The pipe view's tab list reads this; the viewer passes the prop. */
interface MigrationTabState {
  enabled: boolean
  reason: string
}

const MigrationTabContext = createContext<MigrationTabState>({ enabled: false, reason: 'Migration was not run' })

export function MigrationTabProvider({ enabled, reason, children }: { enabled: boolean; reason: string; children: ReactNode }) {
  return <MigrationTabContext.Provider value={{ enabled, reason }}>{children}</MigrationTabContext.Provider>
}

const PREPROCESSING_OFF = 'Preprocessing was not run (detector mode)'
const DETECTIONS_OFF = 'Press Run detection to see the detections'
const DEPTH_OFF = 'Needs the time window (and trace spacing for metres)'
const OFF_TITLE: Partial<Record<Stage, string>> = {
  preprocessing: PREPROCESSING_OFF,
  detections: DETECTIONS_OFF,
  depth: DEPTH_OFF,
}

interface Props {
  stage: Stage
  onStage: (s: Stage) => void
  /** False in detector mode: the Preprocessing tab stays in place but is disabled. */
  preprocessing: boolean
  /** False after Run processing and before Run detection: the Detections tab is disabled. */
  detections?: boolean
  /** False when the run has no depth axis: the Depth tab stays in place but is disabled. */
  depth?: boolean
  /**
   * Pipe location. Omit it to use PipeTabProvider (the viewer does). False keeps the
   * tab in place but disabled, with `pipesReason` as the tooltip.
   */
  pipes?: boolean
  pipesReason?: string
  /**
   * Migration. Omit it to use MigrationTabProvider. False keeps the tab in place
   * but disabled, with `migrationReason` (the server's warning) as the tooltip.
   */
  migration?: boolean
  migrationReason?: string
  /** id of the tab panel the tabs control. */
  controls: string
}

/** A stage's tab has the id STAGE_TAB_ID + stage (for the panel's aria-labelledby). */
export const STAGE_TAB_ID = 'stage-tab-'

/**
 * Tab list above the radargram: one tab per pipeline stage. Arrow keys move between the
 * enabled tabs (Home / End to the first / last) and select them, as in the ARIA tabs pattern.
 */
export function StageTabs({
  stage,
  onStage,
  preprocessing,
  detections = true,
  depth = false,
  pipes,
  pipesReason,
  migration,
  migrationReason,
  controls,
}: Props) {
  const refs = useRef(new Map<Stage, HTMLButtonElement>())
  const phone = useBreakpoint() === 'phone'
  const pipeTab = useContext(PipeTabContext)
  const pipesOn = pipes ?? pipeTab.enabled
  const pipesTitle = pipesReason ?? pipeTab.reason
  const migrationTab = useContext(MigrationTabContext)
  const migrationOn = migration ?? migrationTab.enabled
  const migrationTitle = migrationReason ?? migrationTab.reason
  const enabled = TABS.filter(
    (t) =>
      (t.stage !== 'preprocessing' || preprocessing) &&
      (t.stage !== 'detections' || detections) &&
      (t.stage !== 'migration' || migrationOn) &&
      (t.stage !== 'depth' || depth) &&
      (t.stage !== 'pipes' || pipesOn),
  ).map((t) => t.stage)

  const go = (s: Stage) => {
    onStage(s)
    refs.current.get(s)?.focus()
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const i = enabled.indexOf(stage)
    const n = enabled.length
    let next: Stage | undefined
    if (e.key === 'ArrowRight') next = enabled[(i + 1) % n]
    else if (e.key === 'ArrowLeft') next = enabled[(i - 1 + n) % n]
    else if (e.key === 'Home') next = enabled[0]
    else if (e.key === 'End') next = enabled[n - 1]
    if (!next) return
    e.preventDefault()
    go(next)
  }

  const tabs = (
    <div role="tablist" aria-label="Pipeline stage" className="stage-tabs" onKeyDown={onKeyDown}>
      {TABS.map(({ stage: s, label }) => {
        const on = s === stage
        const off = !enabled.includes(s)
        return (
          <button
            key={s}
            ref={(el) => {
              if (el) refs.current.set(s, el)
              else refs.current.delete(s)
            }}
            id={STAGE_TAB_ID + s}
            role="tab"
            type="button"
            className={'tab' + (on ? ' on' : '')}
            aria-selected={on}
            aria-controls={controls}
            // A disabled tab keeps its place in the order; aria-disabled (not the
            // disabled attribute) so the tooltip still shows on hover.
            aria-disabled={off || undefined}
            title={off ? (s === 'pipes' ? pipesTitle || 'older API' : s === 'migration' ? migrationTitle || 'Migration was not run' : OFF_TITLE[s]) : undefined}
            tabIndex={on ? 0 : -1}
            onClick={() => !off && onStage(s)}
          >
            {label}
          </button>
        )
      })}
    </div>
  )

  // On the Preprocessing tab the checklist sits under the tabs, still above the
  // radargram. The wrapper stays mounted so moving onto the tab does not rebuild
  // the tab buttons (and drop the keyboard focus). Phones edit the same choice
  // in the bottom sheet instead.
  const showSteps = !phone && stage === 'preprocessing'
  return (
    <div
      style={
        showSteps
          ? { display: 'flex', flexDirection: 'column', gap: 8, flex: '1 1 280px', minWidth: 0, alignSelf: 'flex-start' }
          : { display: 'contents' }
      }
    >
      {tabs}
      {showSteps && <StepsSlot collapsible />}
    </div>
  )
}
