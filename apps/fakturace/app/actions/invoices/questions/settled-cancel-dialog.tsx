import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { formatDate } from '../../../domain/dates.ts'
import { confirmedPayments, type Invoice, settledTotal } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { routes } from '../../../routes.ts'
import { askedOnHref } from '../../../ui/asked-from.ts'
import { ActDialog } from './act-dialog.tsx'
import type { QuestionProps } from './question-props.ts'

/** Why it cannot be cancelled and what to do, one paragraph each. */
function reasonsOf(invoice: Invoice): string[] {
  let payments = confirmedPayments(invoice.payments)
  let [only, ...others] = payments
  let isCorrection = invoice.series === 'correction'
  let place = isCorrection ? 'U tohoto opravného dokladu' : 'U faktury'
  let recorded =
    only !== undefined && others.length === 0
      ? `${place} je zapsaná platba ${formatAmountWithCurrency(only.amount)} přijatá ${formatDate(only.on)}.`
      : `${place} jsou zapsané platby v celkové výši ${formatAmountWithCurrency(settledTotal(invoice.payments))}.`

  return isCorrection
    ? [
        tied`${recorded} Před stornem je nutné odebrat všechny platby.`,
        tied`Volba „Vrátit mezi nezaplacené“ je odebere a zapíše odebranou částku do historie. Poté znovu zvolte „Stornovat…“ v menu opravného dokladu.`,
      ]
    : [
        tied`${recorded} Storno by ${others.length === 0 ? 'ji nechalo' : 'je nechalo'} bez dokladu.`,
        tied`Vrácením mezi nezaplacené se platby odeberou z faktury, ale zůstanou v historii; poté znovu zvolte „Stornovat…“ v menu dokladu.`,
        tied`Částku faktury lze změnit bez odebrání plateb volbou „Vystavit opravný doklad“ v menu dokladu.`,
      ]
}

/** _Stornovat_ on a paid invoice: a cancelled one would leave its money on no document (`9h`). */
export function SettledCancelDialog(handle: Handle<QuestionProps>) {
  return () => {
    let { from, invoice } = handle.props
    let named = invoice.series === 'correction' ? 'Opravný doklad' : 'Fakturu'
    return (
      <ActDialog
        action={routes.invoices.markUnpaid.href({ id: invoice.id })}
        backHref={askedOnHref(invoice, from)}
        from={from}
        submitLabel="Vrátit mezi nezaplacené"
        title={tied`${named} ${invoice.number ?? ''} zatím nejde stornovat`}
      >
        {reasonsOf(invoice).map((reason) => (
          <DialogText key={reason}>{reason}</DialogText>
        ))}
      </ActDialog>
    )
  }
}
