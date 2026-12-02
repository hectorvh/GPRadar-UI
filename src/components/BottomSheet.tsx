import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useModal } from '../hooks/useModal'
import { CloseIcon } from './icons'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}

/**
 * Phone sheet anchored to the bottom (setup: processing and metadata). The handle is visual only.
 * showModal() traps focus; Escape closes it; focus goes back to what opened it (the bar button).
 */
export function BottomSheet({ open, onClose, title, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const titleId = useId()

  // Remember what had focus before the sheet opens (this runs before showModal moves focus) ...
  useEffect(() => {
    if (open) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }, [open])

  useModal(ref, open)

  // ... and give it back once it has closed (after close(), when the page is no longer inert).
  // Not every browser does this for a modal <dialog>.
  useEffect(() => {
    if (open) return
    const el = opener.current
    opener.current = null
    if (el?.isConnected) el.focus()
  }, [open])
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault() // close through onClose, so focus goes back as above
          onClose()
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <div className="sheet-head">
        <h2 id={titleId} style={{ fontSize: 16, fontWeight: 600 }}>
          {title}
        </h2>
        <button type="button" className="btn ghost icon" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="sheet-body scroll">{children}</div>
    </dialog>
  )
}
