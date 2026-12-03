import type { RunState } from '../hooks/useRun'
import { nextStep, type RunSteps } from '../lib/runSteps'

const busyLabel = (run: RunState) =>
  run.status === 'queued'
    ? 'Waiting for server…'
    : run.status === 'uploading'
      ? run.progress != null && run.progress < 1
        ? `Uploading… ${Math.round(run.progress * 100)}%`
        : 'Uploading…'
      : 'Running…'

export function RunButtons({ steps, run, size = 'panel' }: { steps: RunSteps; run: RunState; size?: 'panel' | 'inline' }) {
  const busy = run.status === 'queued' || run.status === 'uploading' || run.status === 'running'
  const style = size === 'panel' ? { minHeight: 44, fontSize: 15 } : { minHeight: 40 }
  const full = steps.mode === 'full'
  // The button of the step in progress shows the spinner and progress.
  const busyStep: 'process' | 'detect' = full ? 'process' : 'detect'
  // Primary styling on the step that comes next (none when both are done for this setup).
  const next = nextStep(steps)

  const button = (step: 'process' | 'detect', label: string, enabled: boolean, onClick: () => void, title: string) => (
    <button
      type="button"
      className={next === step ? 'btn primary' : 'btn'}
      style={style}
      onClick={onClick}
      disabled={!enabled || busy}
      aria-busy={busy && busyStep === step}
      title={title}
    >
      {busy && busyStep === step && <span className="spin" aria-hidden="true" />}
      {busy && busyStep === step ? busyLabel(run) : label}
    </button>
  )

  return (
    <div className={'run-buttons' + (size === 'inline' ? ' inline' : '')}>
      {full && button('process', '1 · Run processing', steps.canProcess, steps.onProcess, steps.processTitle)}
      {button('detect', full ? '2 · Run detection' : 'Run detection', steps.canDetect, steps.onDetect, steps.detectTitle)}
    </div>
  )
}
