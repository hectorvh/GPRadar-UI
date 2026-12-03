import type { Mode, RunResponse } from './types'

/**
 * What the Run buttons can do now. Full pipeline: "Run processing" first, then "Run detection"
 * (enabled once the processed radargram is on screen for the current setup). Detector only:
 * "Run detection" alone.
 */
export interface RunSteps {
  mode: Mode
  canProcess: boolean
  canDetect: boolean
  onProcess: () => void
  onDetect: () => void
  /** Why a disabled button is disabled (tooltip), or how to use it. */
  processTitle: string
  detectTitle: string
}

/** The result already has a depth axis or a migrated image, so those tabs can open. */
export function holdsDepth(result: RunResponse): boolean {
  return !!result.axes.depth || !!result.images.migrated_png
}

/** The result already has a circle fit, so Pipe location can open. */
export function holdsPipes(result: RunResponse): boolean {
  return result.detections.some((d) => d.circle != null)
}

/** The step a single button (phone action bar, Ctrl + Enter) runs next. */
export function nextStep(s: Pick<RunSteps, 'mode' | 'canProcess' | 'canDetect'>): 'process' | 'detect' | null {
  if (s.mode === 'full') return s.canDetect ? 'detect' : s.canProcess ? 'process' : null
  return s.canDetect ? 'detect' : null
}
