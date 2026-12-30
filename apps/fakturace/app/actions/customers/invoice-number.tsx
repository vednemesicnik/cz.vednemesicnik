import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import type { Handle } from 'remix/component'

import type { Invoice } from '../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'

/** A draft has none, so a screen reader hears its amount, which tells two of them apart. */
export function InvoiceNumber(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let { number, total } = handle.props.invoice
    return number === null ? (
      <>
        bez čísla<span class="vdm-sr-only">{`, ${formatAmountWithCurrency(total)}`}</span>
      </>
    ) : (
      <TabularFigure>{number}</TabularFigure>
    )
  }
}
