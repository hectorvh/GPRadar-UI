import type { Mode } from './types'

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

/** The step a single button (phone action bar, Ctrl + Enter) runs next. */
export function nextStep(s: Pick<RunSteps, 'mode' | 'canProcess' | 'canDetect'>): 'process' | 'detect' | null {
  if (s.mode === 'full') return s.canDetect ? 'detect' : s.canProcess ? 'process' : null
  return s.canDetect ? 'detect' : null
}
