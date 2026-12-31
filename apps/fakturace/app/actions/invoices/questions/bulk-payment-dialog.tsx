import { DialogRecord } from '@vednemesicnik/ui/public/dialog-record/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { amountOutstanding, type Invoice } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { routes } from '../../../routes.ts'
import type { AskedFrom } from '../../../ui/asked-from.ts'
import { invoiceListHref, type InvoiceListView } from '../../../ui/invoice-list-address.ts'
import { invoices as invoiceCount } from '../../../ui/public/plurals.ts'
import { SELECTED_FIELD } from '../public/selected-field.ts'
import { ActDialog } from './act-dialog.tsx'
import { DateField } from './date-field.tsx'
import { NoticeDialog } from './notice-dialog.tsx'
import { PaymentMethodField } from './payment-method-field.tsx'
import { readRefusal, type Refusal } from './refusal.ts'

export type BulkPaymentDialogProps = {
  /** The picked invoices that something is still owed on. */
  invoices: readonly Invoice[]
  refusal?: Refusal
  today: Temporal.PlainDate
  view: InvoiceListView
}

/** _Označit jako zaplacené_ over the picked invoices (`9f`): one day and one way for all of them. */
export function BulkPaymentDialog(handle: Handle<BulkPaymentDialogProps>) {
  return () => {
    let { invoices, refusal, today, view } = handle.props
    let backHref = invoiceListHref(view)
    if (invoices.length === 0) {
      return (
        <NoticeDialog backHref={backHref} title={tied`Vybrané faktury už jsou zaplacené`}>
          <DialogText>
            {tied`Žádná z nich už nemá co zaplatit. Platby najdete v historii každé faktury.`}
          </DialogText>
        </NoticeDialog>
      )
    }

    let { errorOf, typed } = readRefusal(refusal)
    let from: AskedFrom = { page: 'list', view }
    let owed = invoices.reduce((sum, invoice) => sum + amountOutstanding(invoice), 0)
    return (
      <ActDialog
        action={routes.invoices.markSelectedPaid.href()}
        backHref={backHref}
        from={from}
        isBodyFocused={refusal !== undefined}
        submitLabel="Označit jako zaplacené"
        title={tied`Označit vybrané faktury jako zaplacené?`}
      >
        {invoices.map((invoice) => (
          <input key={invoice.id} name={SELECTED_FIELD} type="hidden" value={invoice.id} />
        ))}
        <DialogRecord
          name={tied`${invoiceCount(invoices.length)} · ${formatAmountWithCurrency(owed)}`}
        >
          {invoices.map((invoice) => invoice.number ?? '').join(', ')}
        </DialogRecord>
        <DialogText>
          {tied`Každá faktura dostane platbu na celou částku, která na ní zbývá.`}
        </DialogText>
        <RequiredLegend isOneField />
        <DateField
          error={errorOf('paidOn')}
          hint={tied`Určuje měsíc, ve kterém se platba počítá jako zaplacená.`}
          label="Datum platby"
          max={today}
          name="paidOn"
          value={typed('paidOn', today.toString())}
        />
        <PaymentMethodField chosen={typed('paymentMethod', 'bank')} />
      </ActDialog>
    )
  }
}
