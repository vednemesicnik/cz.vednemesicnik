import { DialogRecord } from '@vednemesicnik/ui/public/dialog-record/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import type { Invoice } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency, formatSigned } from '../../../domain/public/money.ts'
import { termInSentence } from '../../../ui/term-in-sentence.ts'

export type InvoiceRecordProps = {
  invoice: Invoice
  /** The day the invoice falls due, where the act has something to do with it. */
  isTermShown?: boolean
}

/** The invoice a question is about: its customer and amount, which its title does not name. */
export function InvoiceRecord(handle: Handle<InvoiceRecordProps>) {
  return () => {
    let { invoice, isTermShown = false } = handle.props
    let amount = formatSigned(invoice.total, formatAmountWithCurrency)
    return (
      <DialogRecord name={invoice.customer.name || tied`Odběratel není uveden`}>
        {isTermShown ? tied`${amount} · ${termInSentence(invoice)}` : amount}
      </DialogRecord>
    )
  }
}
