import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { Invoice } from '../../../domain/invoice.ts'
import { internalNotePopoverId, popoverAnchorName } from '../../../ui/invoice-actions.ts'
import { NoteIcon } from '../../../ui/note-icon.tsx'
import { focusRing } from '../../../ui/public/focus.ts'
import { mutedStyle } from './styles.ts'

/* The label carries its four words on purpose: without them the row is a sentence floating
   under the subtitle, and the one thing it must never read as is something the document says. */
const noteRowStyle = css({
  alignItems: 'flex-start',
  background: 'transparent',
  border: 0,
  borderRadius: 'var(--radius-sm)',
  color: 'var(--color-text)',
  cursor: 'pointer',
  display: 'inline-flex',
  font: 'inherit',
  fontSize: 'var(--font-size-xs)',
  gap: '7px',
  lineHeight: 'var(--line-height-xs)',
  margin: '9px 0 0 -6px',
  maxWidth: '62ch',
  padding: '3px 9px 4px 6px',
  textAlign: 'start',

  '&:hover': { background: 'var(--color-row-hover)' },

  ...focusRing,

  /* Two lines and then an ellipsis: a note may be a paragraph, and the head is the one block
     whose height everything below it inherits. The clamp sits on the line rather than on the
     text inside it — `-webkit-box` makes a block of whatever it is put on, so clamping the text
     alone drops it under the label, and `7l` draws the two beside each other. */
  '& [data-note-line]': {
    display: '-webkit-box',
    overflow: 'hidden',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: '2',
  },

  /* The icon sits centred on the **first line**, not on the row: centring the row would push it
     into the middle of a two-line note, away from the words it belongs to. Half of what the
     first line box has over the icon, written as that sum so it follows the step and the
     leading if either moves. */
  '& svg': {
    color: 'var(--color-ink-faint)',
    flex: 'none',
    marginTop: 'calc((1em * var(--line-height-xs) - 14px) / 2)',
  },
})

/**
 * The note in the head — a quiet line that is also the trigger of its panel.
 *
 * The head is where the app speaks about the document, and none of what it says there is
 * printed on the invoice; a note standing under the items reads as a field the document
 * carries. It stands on every doklad, empty ones included: the note is discoverable nowhere
 * else, and a popover's trigger is permanent (`Navigace a hlášky → Popover`) — one that comes and goes
 * with the state cannot be learnt. An empty field is the label, the icon and a dash, differing
 * from a written one in the value alone; the word for what happens next is the tooltip's.
 *
 * On the detail this row is the note's only trigger. The menu item is the list's.
 *
 * It is also the whole of what `GET /invoices/issued/:id/note` answers, so the frame under the
 * head can ask for the sentence again instead of anything drawing it a second time. Nothing
 * here is addressed by a script; a save reloads the region and the server draws this again.
 */
export function InternalNoteRow(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let { invoice } = handle.props
    let isEmpty = invoice.internalNote === ''

    return (
      <button
        aria-label={isEmpty ? 'Přidat interní poznámku' : 'Upravit interní poznámku'}
        mix={noteRowStyle}
        popovertarget={internalNotePopoverId(invoice.id)}
        /* The panel hangs from here by name rather than by being invoked from here — one rule
           for both surfaces, and in the table the two are different elements. */
        style={{ anchorName: popoverAnchorName(internalNotePopoverId(invoice.id)) }}
        /* The note itself, because the row shows at most two lines of it. What the button does
           is in the label above — a tooltip repeating *Upravit* would spend the one place the
           rest of the sentence can live. */
        title={isEmpty ? 'Přidat interní poznámku' : invoice.internalNote}
        type="button"
      >
        <NoteIcon label={null} size={14} />
        <span data-note-line>
          <span mix={mutedStyle}>Interní poznámka</span> {isEmpty ? '—' : invoice.internalNote}
        </span>
      </button>
    )
  }
}
