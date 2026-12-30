import { StatusTag, type StatusTone } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import {
  type CorrectionAddendum,
  type Invoice,
  invoiceState,
  type InvoiceState,
  stateLabel,
} from '../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import { invoiceStateNote } from '../invoice-state-note.ts'

/* By who is on the move: amber waits for us, blue is on its way to the customer, red went wrong or
   passed its day, gray asks nothing of anybody (`3b`). */
const TONES: Record<InvoiceState, StatusTone> = {
  cancelled: 'neutral',
  correcting: 'waiting',
  correction: 'neutral',
  draft: 'neutral',
  issued: 'waiting',
  overdue: 'problem',
  overpaid: 'waiting',
  paid: 'done',
  partial: 'problem',
  sent: 'running',
  uncollectible: 'neutral',
  undelivered: 'problem',
}

export type InvoiceStateTagProps = {
  /**
   * What a corrective document of the invoice leaves open. The tag has one line under it, and this
   * takes it, since it asks for something (`7j`).
   */
  addendum?: CorrectionAddendum | null
  invoice: Invoice
  /** The row says the number, or that there is none, so the tag of a draft does not repeat it. */
  isNumberShown?: boolean
  today: Temporal.PlainDate
}

/** The state of an invoice in a row of a list, with one line that says more about it. */
export function InvoiceStateTag(handle: Handle<InvoiceStateTagProps>) {
  return () => {
    let { addendum = null, invoice, isNumberShown = false, today } = handle.props
    let state = invoiceState(invoice, today)
    let detail =
      addendum === null
        ? isNumberShown && state === 'draft'
          ? null
          : invoiceStateNote(invoice, state, today, false)
        : `${addendum.kind === 'refund' ? 'vrátit' : 'doplatit'} ${formatAmountWithCurrency(addendum.amount)} · ${addendum.number}`

    return (
      <StatusTag detail={detail === null ? undefined : tied`${detail}`} tone={TONES[state]}>
        {stateLabel(state)}
      </StatusTag>
    )
  }
}
