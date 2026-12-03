import { HomeIntro, HomeSteps } from './EmptyState'

interface Props {
  width: number
  showSamples: boolean
}

/** Right column on Home (desktop and tablet): what GPRadar does and how. */
export function HomePanel({ width, showSamples }: Props) {
  return (
    <aside className="panel scroll home-panel" aria-label="About GPRadar" style={{ width }}>
      <HomeIntro showSamples={showSamples} />
      <HomeSteps />
    </aside>
  )
}
