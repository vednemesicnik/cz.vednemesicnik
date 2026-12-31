import { DialogRecord } from '@vednemesicnik/ui/public/dialog-record/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { dueDateOnDocument, type Invoice } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency, formatSigned } from '../../../domain/public/money.ts'

/* _Při předání_ stands inside a sentence here. */
function lowerFirst(text: string): string {
  return `${text.charAt(0).toLowerCase()}${text.slice(1)}`
}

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
      <DialogRecord name={invoice.customer.name === '' ? 'Bez odběratele' : invoice.customer.name}>
        {isTermShown
          ? tied`${amount} · splatnost ${lowerFirst(dueDateOnDocument(invoice))}`
          : amount}
      </DialogRecord>
    )
  }
}
