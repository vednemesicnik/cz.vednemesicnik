import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { Invoice } from '../../domain/invoice.ts'
import { NoteIcon } from '../../ui/note-icon.tsx'

const noteStyle = css({
  color: 'var(--text-tertiary)',
  marginInlineStart: '5px',
  '& svg': { verticalAlign: '-1px' },
})

/** A sign that the invoice has a note of ours, which is written on its page. */
export function NoteMark(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let { internalNote } = handle.props.invoice
    return internalNote === '' ? null : (
      <span mix={noteStyle} title={internalNote}>
        <NoteIcon label="má interní poznámku" size={13} />
      </span>
    )
  }
}
