/**
 * The API's notes on the run (result.warnings), e.g. "Depth uses a constant velocity and is
 * approximate." Shown at the end of the results: after the detections or pipe table, or right
 * under the viewer while no table is shown.
 */

/** The old SEC sentence. The step checklist explains SEC; an API 2.1 response may still send it. */
export const OLD_SEC_WARNING = 'The detector was trained on AGC-style images; SEC was validated on few scenes.'

/** The notes to show: blank ones and the old SEC sentence left out. */
// Shared with the tests; not a component.
// eslint-disable-next-line react-refresh/only-export-components
export function shownNotes(warnings: string[]): string[] {
  return warnings.filter((w) => w.trim() !== '' && w.trim() !== OLD_SEC_WARNING)
}

export function ResultNotes({ warnings }: { warnings: string[] }) {
  const notes = shownNotes(warnings)
  if (notes.length === 0) return null
  return (
    <div className="note result-notes" role="status" aria-label="Run notes">
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {notes.map((w, i) => (
          <li key={i}>{w}</li>
        ))}
      </ul>
    </div>
  )
}
