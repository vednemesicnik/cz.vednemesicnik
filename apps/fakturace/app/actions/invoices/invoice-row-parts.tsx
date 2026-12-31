import { PhoneRowLate } from '@vednemesicnik/ui/public/phone-row-late/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import type { Handle } from 'remix/component'

import {
  dueDateOnDocument,
  hasDueDateOnDocument,
  type Invoice,
  isOutstanding,
} from '../../domain/invoice.ts'
import { NoteIcon } from '../../ui/note-icon.tsx'
import { termInSentence } from '../../ui/term-in-sentence.ts'

/** Whether the row says when the invoice falls due: a draft and a cancelled one never do. */
export function hasTermInList({ status }: Invoice): boolean {
  return status !== 'draft' && status !== 'cancelled'
}

export type InvoiceTermProps = {
  invoice: Invoice
  /** Inside a line, after _splatnost_, rather than alone in its column. */
  isInSentence?: boolean
  today: Temporal.PlainDate
}

/**
 * When the invoice falls due. A term that passed while something is still owed is red, since the
 * tag beside it may say another state.
 */
export function InvoiceTerm(handle: Handle<InvoiceTermProps>) {
  return () => {
    let { invoice, isInSentence = false, today } = handle.props
    if (!hasTermInList(invoice)) return '—'

    let term = (
      <TabularFigure>
        {isInSentence ? termInSentence(invoice) : dueDateOnDocument(invoice)}
      </TabularFigure>
    )
    let isLate =
      hasDueDateOnDocument(invoice) &&
      isOutstanding(invoice) &&
      Temporal.PlainDate.compare(invoice.dueDate, today) < 0
    return isLate ? (
      <PhoneRowLate>
        {term}
        <span class="vdm-sr-only"> po splatnosti</span>
      </PhoneRowLate>
    ) : (
      term
    )
  }
}

/** A sign that the invoice has a note of ours, which is written on its page. */
export function NoteMark(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let { internalNote } = handle.props.invoice
    return internalNote === '' ? null : (
      <span title={internalNote}>
        <NoteIcon label="má interní poznámku" size={13} />
      </span>
    )
  }
}
