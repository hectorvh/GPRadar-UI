import type { CSSProperties } from 'react'
import { depthCaption, depthFrameStyle } from '../lib/format'
import type { Axes as AxesT, Detection } from '../lib/types'
import { Axes } from './Axes'
import { BoxOverlay } from './BoxOverlay'

interface ToolsProps {
  equalScale: boolean
  onEqualScale: (on: boolean) => void
  /** False when the horizontal axis is traces: a metre across is not known. */
  metres: boolean
  showBoxes: boolean
  onShowBoxes: (on: boolean) => void
}

/** 1:1 scale and Show detections, beside the tabs (or in the phone bar). */
export function DepthTools(p: ToolsProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
        <input type="checkbox" checked={p.metres && p.equalScale} disabled={!p.metres} onChange={(e) => p.onEqualScale(e.target.checked)} />
        1:1 scale
      </label>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
        <input type="checkbox" checked={p.showBoxes} onChange={(e) => p.onShowBoxes(e.target.checked)} />
        Show detections
      </label>
    </div>
  )
}

interface FrameProps {
  src: string | null
  alt: string
  axes: AxesT
  phone: boolean
  equalScale: boolean
  showBoxes: boolean
  detections: Detection[]
  selectedId: number | null
  onSelect: (id: number) => void
  widthPx: number
  heightPx: number
  /** Shown when the processed image was not in the response. */
  missing: string
}

/** Processed radargram with a depth axis, the 1:1 frame, and the velocity caption. */
export function DepthFrame(p: FrameProps) {
  const { scroll, frameWidth, aspect } = depthFrameStyle(p.axes, p.equalScale, p.widthPx, p.heightPx)
  const caption: CSSProperties = {
    display: 'flex',
    gap: 12,
    flexWrap: 'wrap',
    marginTop: p.phone ? 22 : 26,
    fontSize: p.phone ? 11 : 12,
    color: 'var(--muted)',
  }
  return (
    <>
      <div className={scroll ? 'rg-scroll scroll' : undefined}>
        <div style={{ position: 'relative', width: frameWidth, margin: scroll ? 0 : '0 auto', flex: '0 0 auto' }}>
          <div style={{ position: 'relative', aspectRatio: aspect, borderRadius: 4, overflow: 'hidden', background: '#7d7d7d' }}>
            {p.src ? (
              <img className="radargram-img" src={p.src} alt={p.alt} draggable={false} />
            ) : (
              <div className="placeholder" role="status">
                <span>{p.missing}</span>
              </div>
            )}
          </div>
          {p.showBoxes && <BoxOverlay detections={p.detections} selectedId={p.selectedId} onSelect={p.onSelect} />}
          <Axes axes={p.axes} compact={p.phone} vertical="depth" />
        </div>
      </div>
      {p.axes.depth && <figcaption style={caption}>{depthCaption(p.axes.depth.velocity_m_ns)}</figcaption>}
    </>
  )
}
