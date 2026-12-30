import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { CorrectionAddendum, Invoice, InvoiceState } from '../domain/invoice.ts'
import { invoiceState, stateLabel } from '../domain/invoice.ts'
import { formatAmountWithCurrency } from '../domain/public/money.ts'
import { invoiceStateNote } from './invoice-state-note.ts'

/**
 * The invoice's state as the design's status cell: one tag, and at most one quiet
 * line under it saying more about the *same* fact.
 *
 * Colour carries meaning and the design fixes what: green done, amber waiting on
 * you, blue in flight, red gone wrong, grey out of play. Three rules shape this:
 *
 * - the tag never wraps, so a day count lives in the line underneath, never in the
 *   tag ("Po splatnosti" + "12 dní", not "Po splatnosti — 12 dní");
 * - exactly one tag, whatever else is true. A sent invoice that is also late reads
 *   "Po splatnosti", because a problem outranks a countdown — that priority lives
 *   in `invoiceState`, not here;
 * - the row's background is never tinted by status. Urgency is the tag's job, which
 *   is why a cancelled invoice is dimmed and its *amount* struck in the table
 *   rather than anything happening in this cell.
 */

const cellStyle = css({
  /* The column shrink-wraps its two children rather than the tag pushing itself out of a
     stretch — a tag that sets its own alignment top-aligns wherever it is used on a row. */
  alignItems: 'flex-start',
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
})

const tagStyle = css({
  border: '1px solid transparent',
  borderRadius: 'var(--radius-pill)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 500,
  letterSpacing: 'var(--tracking-normal)',
  lineHeight: 'var(--line-height-2xs)',
  padding: '3px 9px',
  whiteSpace: 'nowrap',
})

/*
 * The grey states read the neutral alias rather than a fifth state quartet, and they have
 * no `solid`. Grey is not a state but the absence of one — a coloured tag carries a filled
 * dot because it is reporting something, and these have nothing to report.
 */
const TAG_STYLES: Record<InvoiceState, ReturnType<typeof css>> = {
  cancelled: css({ background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)' }),
  // Amber: it is waiting on us, and the design puts it above being late for
  // exactly that reason — what this row needs is a correction, not a reminder.
  correcting: css({
    background: 'var(--color-warn-fill)',
    borderColor: 'var(--color-warn-line)',
    color: 'var(--color-warn-ink)',
  }),
  // Grey with the cancelled and the draft: nothing is owed and nothing is chased.
  correction: css({ background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)' }),
  draft: css({ background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)' }),
  issued: css({
    background: 'var(--color-warn-fill)',
    borderColor: 'var(--color-warn-line)',
    color: 'var(--color-warn-ink)',
  }),
  overdue: css({ background: 'var(--color-danger-fill)', color: 'var(--color-danger-ink)' }),
  /* Red with the rest of "něco se pokazilo nebo uteklo" — 3b's palette. */
  undelivered: css({ background: 'var(--color-danger-fill)', color: 'var(--color-danger-ink)' }),
  // Amber, not green: the money is in but the excess is a decision waiting on us.
  overpaid: css({
    background: 'var(--color-warn-fill)',
    borderColor: 'var(--color-warn-line)',
    color: 'var(--color-warn-ink)',
  }),
  paid: css({ background: 'var(--color-ok-fill)', color: 'var(--color-ok-ink)' }),
  // Red: part of the money is missing, which is a problem and not a countdown.
  partial: css({ background: 'var(--color-danger-fill)', color: 'var(--color-danger-ink)' }),
  sent: css({ background: 'var(--color-info-fill)', color: 'var(--color-info-ink)' }),
  // Grey: the document stands, the money is simply not coming.
  uncollectible: css({ background: 'var(--color-neutral-100)', color: 'var(--color-neutral-700)' }),
}

const noteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

/* Amber, `7j`'s *„žlutý doplněk"*: something is still waiting on us, on the other document. */
const addendumStyle = css({
  color: 'var(--color-warn-ink)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const alarmNoteStyle = css({
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

export type StatusTagProps = {
  state: InvoiceState
}

/**
 * The tag on its own, for a header that has room for the fact but not for the line under
 * it — the preview's bar draws one beside the invoice's name.
 */
export function StatusTag(handle: Handle<StatusTagProps>) {
  return () => {
    let { state } = handle.props

    return <span mix={[tagStyle, TAG_STYLES[state]]}>{stateLabel(state)}</span>
  }
}

export type StatusChipProps = {
  /**
   * What the invoice still has open through a corrective document, which takes the second line
   * in place of the state's own note — the cell holds one (`05 Řádek tabulky` → *Buňka stavu*), and
   * *vrátit …* / *doplatit …* is the one that asks for something.
   */
  addendum?: CorrectionAddendum | null
  /**
   * Whether the surface already says what this document is, beside the tag.
   *
   * The doklad's head does — a grey line naming the customer, the invoice being corrected and
   * the date — and a table row does not. It decides where a description goes rather than
   * whether it is said at all: exactly one of the two carries it, and `7m` settles which.
   */
  hasDescription?: boolean
  invoice: Invoice
  today: Temporal.PlainDate
}

export function StatusChip(handle: Handle<StatusChipProps>) {
  return () => {
    let { addendum = null, hasDescription = false, invoice, today } = handle.props

    let state = invoiceState(invoice, today)

    if (addendum !== null) {
      let verb = addendum.kind === 'refund' ? 'vrátit' : 'doplatit'

      return (
        <div mix={cellStyle}>
          <StatusTag state={state} />
          <span class="num" mix={addendumStyle}>
            {verb} {formatAmountWithCurrency(addendum.amount)} · {addendum.number}
          </span>
        </div>
      )
    }

    let note = invoiceStateNote(invoice, state, today, hasDescription)

    return (
      <div mix={cellStyle}>
        <StatusTag state={state} />
        {note === null ? null : (
          <span
            class="num"
            mix={state === 'overdue' || state === 'undelivered' ? alarmNoteStyle : noteStyle}
          >
            {note}
          </span>
        )}
      </div>
    )
  }
}
