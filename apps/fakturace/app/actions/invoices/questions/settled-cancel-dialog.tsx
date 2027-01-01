import { DialogRecord } from '@vednemesicnik/ui/public/dialog-record/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { formatDate } from '../../../domain/dates.ts'
import { confirmedPayments, settledTotal } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { routes } from '../../../routes.ts'
import { askedOnHref } from '../../../ui/asked-from.ts'
import { removePaymentsLabel } from '../../../ui/invoice-actions.ts'
import { ActDialog } from './act-dialog.tsx'
import { capitalized, documentWords } from './document-words.ts'
import type { QuestionProps } from './question-props.ts'

/**
 * _Stornovat_ on an invoice with a payment, in part or in full: cancelled, it would leave the money on
 * no document (`9h`).
 */
export function SettledCancelDialog(handle: Handle<QuestionProps>) {
  return () => {
    let { from, invoice } = handle.props
    let { accusative, nominative } = documentWords(invoice)
    let [only, ...others] = confirmedPayments(invoice.payments)
    let isOne = others.length === 0
    let recorded =
      only !== undefined && isOne
        ? tied`Platba ze dne ${formatDate(only.on)} · ${formatAmountWithCurrency(only.amount)}`
        : tied`Platby celkem · ${formatAmountWithCurrency(settledTotal(invoice.payments))}`
    /* A written-off one stays written off when its payments go. */
    let whatFollows =
      invoice.writeOff !== null
        ? isOne
          ? tied`Odeberte platbu a pak znovu zvolte „Stornovat…“. Platba zůstane v historii.`
          : tied`Odeberte všechny platby a pak znovu zvolte „Stornovat…“. Platby zůstanou v historii.`
        : isOne
          ? tied`Po odebrání platby se ${nominative} vrátí mezi nezaplacené. Platba zůstane v historii. Pak znovu zvolte „Stornovat…“.`
          : tied`Po odebrání plateb se ${nominative} vrátí mezi nezaplacené. Platby zůstanou v historii. Pak znovu zvolte „Stornovat…“.`

    return (
      <ActDialog
        action={routes.invoices.markUnpaid.href({ id: invoice.id })}
        backHref={askedOnHref(invoice, from)}
        from={from}
        submitLabel={removePaymentsLabel(invoice)}
        title={tied`${capitalized(accusative)} ${invoice.number ?? ''} zatím nelze stornovat`}
      >
        <DialogRecord name={invoice.customer.name}>{recorded}</DialogRecord>
        <DialogText>{whatFollows}</DialogText>
        {invoice.series === 'correction' ? null : (
          <DialogText>
            {tied`Pokud chcete ${isOne ? 'platbu' : 'platby'} ponechat, můžete místo storna vystavit opravný doklad.`}
          </DialogText>
        )}
      </ActDialog>
    )
  }
}
