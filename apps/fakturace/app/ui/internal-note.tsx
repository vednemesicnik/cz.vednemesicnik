import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { Invoice } from '../domain/invoice.ts'
import { routes } from '../routes.ts'
import { CsrfField } from './csrf-field.tsx'
import {
  internalNoteFrameName,
  internalNotePopoverId,
  popoverAnchorName,
} from './invoice-actions.ts'
import { smallPrimaryButton } from './public/button.ts'
import { inputStyle } from './public/input-style.ts'
import { InternalNoteIsland } from './public/internal-note-island.tsx'

/**
 * The panel the internal note is written in — one component, both surfaces.
 *
 * `7k` gives the note a popover rather than a dialog: *"Popover u dokladu, ne dialog — poznámka
 * není na faktuře."* It is our own record, never sent and never printed, and a modal would
 * announce it as a decision. `popover` rather than a panel of our own, because the browser
 * brings Esc, dismissal on a click outside and the top layer with it.
 *
 * Editable whatever the state, including paid: locking our own note along with the document
 * would protect nothing.
 *
 * Shared because the note is edited **in place on both surfaces** — the detail's head row and
 * the invoice table's row menu open the same panel. Until 13 Aug 2026 the table's item merely
 * navigated to the doklad, which is what an item called *Upravit* must not do: it promises an
 * edit and delivers a page.
 *
 * **Every way out saves** — the button, Esc, a click outside, Cmd/Ctrl+Enter — and nothing
 * discards, because the field may hold a paragraph and Esc is the gesture people close panels
 * with without thinking. Enter makes a new line. Until `internal-note-island.tsx` hydrates it
 * the browser does the closing and the form posts the old way, which is the fallback rather
 * than a second implementation.
 *
 * `heading` is the document's number, and the table is the reason it exists — a panel floating
 * over a table of fifty rows has to say which row it belongs to. The detail passes none: there
 * the doklad is the whole page.
 *
 * `from` is the address the screen this panel stands on has, and only a submission the browser
 * makes on its own ever reads it: without JavaScript the form posts and the server has to send
 * somebody back where they were writing. The detail passes none, because there the doklad is
 * where the route lands anyway.
 */

const panelStyle = css({
  background: 'var(--color-surface-raised)',
  border: '1px solid var(--color-line-control)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-md)',
  padding: '13px 14px',
  textAlign: 'start',
  width: 'min(340px, calc(100vw - 32px))',

  /*
   * Under the trigger the panel belongs to, which is **not** always the thing that opened it:
   * in the table the invoker is an item of the row menu, and `Navigace a hlášky → Popover` puts the
   * anchor on the row's own "⋯" instead. So the anchor is named rather than `auto`, and the
   * name is set on the element below — see `popoverAnchorName`.
   *
   * Where anchoring is not implemented the popover keeps the centred placement the browser
   * gives it: a worse place, never a wrong one.
   */
  '@supports (position-area: bottom)': {
    inset: 'auto',
    margin: '6px 0 0',
    /* Both keywords physical: `position-area` drops the whole declaration if one of the two is
       logical, and a dropped declaration leaves the panel in the page's top corner. */
    positionArea: 'bottom span-right',
  },
})

const headingStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  marginBottom: '7px',
})

const fieldStyle = css({ display: 'flex', flexDirection: 'column', gap: '6px' })

/*
 * Four rows, and it must not grow: the panel is anchored, so a field growing under the typing
 * hand would flip the whole panel over its own trigger the moment the space below ran out.
 * What does not fit scrolls inside.
 */
const areaStyle = css({
  minHeight: 'calc(4 * 1em * var(--line-height-xs) + 16px)',
  resize: 'none',
})

/** The quiet label above the field — the same step the dialogs' labels take. */
const labelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const mutedStyle = css({ color: 'var(--color-ink-soft)' })

const actionsStyle = css({
  display: 'flex',
  gap: '8px',
  justifyContent: 'flex-end',
  marginTop: '11px',
})

export function InternalNotePanel(
  handle: Handle<{ from?: string; heading?: string; invoice: Invoice }>,
) {
  return () => {
    let { from, heading, invoice } = handle.props
    let id = internalNotePopoverId(invoice.id)
    let fieldId = `${id}-field`

    /* The anchor is per instance, so it cannot live in `panelStyle` with the rest: every row of
       the table draws one of these and each hangs from its own row's "⋯". */
    return (
      <div
        id={id}
        mix={panelStyle}
        popover="auto"
        style={{ positionAnchor: popoverAnchorName(id) }}
      >
        {/* What the server holds, so the island knows a close that changed nothing and can
            keep quiet — most panels in a table are opened and looked at, not written in. */}
        <form
          action={routes.invoices.saveNote.href({ id: invoice.id })}
          data-note-saved={invoice.internalNote}
          method="post"
        >
          <CsrfField />
          {from === undefined ? null : <input name="from" type="hidden" value={from} />}
          <InternalNoteIsland frame={internalNoteFrameName(invoice.id)} />
          {heading === undefined ? null : <div mix={headingStyle}>{heading}</div>}
          <div mix={fieldStyle}>
            <label for={fieldId} mix={labelStyle}>
              Interní poznámka <span mix={mutedStyle}>— odběratel ji nevidí</span>
            </label>
            {/* `autofocus` fires when the popover opens, not on load: until then the field is
                inside a `display: none` panel, which the browser skips. */}
            <textarea
              autofocus
              id={fieldId}
              mix={[inputStyle, areaStyle]}
              name="internalNote"
              placeholder="Jen pro nás — na faktuře se neobjeví."
              rows={4}
              value={invoice.internalNote}
            />
          </div>
          <div mix={actionsStyle}>
            {/* One button, because there is nothing to choose between: every way out of this
                panel saves. A panel that may not discard has no second answer to offer —
                `Navigace a hlášky → Popover`, *„zahodit smí jen panel, jehož obsah se dá napsat
                znovu"*. Emptying the field is how a note is deleted; a button for it would be
                the discard this panel is not allowed to have. */}
            <button mix={smallPrimaryButton} type="submit">
              Hotovo
            </button>
          </div>
        </form>
      </div>
    )
  }
}
