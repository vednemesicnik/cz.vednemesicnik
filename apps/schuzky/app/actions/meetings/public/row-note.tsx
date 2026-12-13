import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { ROW_NOTES } from '../../../domain/public/estimate-words.ts'

export type RowNoteKind = keyof typeof ROW_NOTES

const KINDS = Object.keys(ROW_NOTES) as RowNoteKind[]

const notesStyle = css({
  color: 'var(--text-secondary)',
  display: 'grid',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: '8px 0 0',
  '@media (scripting: none)': { display: 'none' },
})

/* All of them share a cell, as tall as the longest, so the button under them stays put. */
const noteStyle = css({ gridArea: '1 / 1', '&[data-off]': { visibility: 'hidden' } })

/** The one sentence under the date rows about what stands beside them (`12d`). */
export function RowNote(handle: Handle<{ kind: RowNoteKind }>) {
  return () => (
    <p mix={notesStyle}>
      {KINDS.map((kind) => (
        <span data-off={kind === handle.props.kind ? undefined : ''} key={kind} mix={noteStyle}>
          {ROW_NOTES[kind]}
        </span>
      ))}
    </p>
  )
}
