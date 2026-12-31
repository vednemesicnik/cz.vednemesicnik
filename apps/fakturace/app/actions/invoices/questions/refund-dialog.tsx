import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { correctionSize } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { routes } from '../../../routes.ts'
import { askedOnHref } from '../../../ui/asked-from.ts'
import { ActDialog } from './act-dialog.tsx'
import { DateField } from './date-field.tsx'
import type { QuestionProps } from './question-props.ts'
import { readRefusal } from './refusal.ts'

/** _Označit vrácení_ of the money a corrective document takes off its invoice (`7m`). */
export function RefundDialog(handle: Handle<QuestionProps & { today: Temporal.PlainDate }>) {
  return () => {
    let { from, invoice, refusal, today } = handle.props
    let { errorOf, typed } = readRefusal(refusal)
    let amount = formatAmountWithCurrency(correctionSize(invoice))
    let corrected = invoice.corrects === null ? 'faktury' : `faktury ${invoice.corrects.number}`
    return (
      <ActDialog
        action={routes.invoices.refund.href({ id: invoice.id })}
        backHref={askedOnHref(invoice, from)}
        from={from}
        isBodyFocused={refusal !== undefined}
        submitLabel="Označit vrácení"
        title={tied`Označit vrácení ${amount}?`}
      >
        <DialogText>
          {tied`Doklad ${invoice.number ?? ''} dostane datum vrácení a z ${corrected} zmizí doplněk vrátit ${amount}. Částka ani stav faktury se nemění.`}
        </DialogText>
        <RequiredLegend isOneField />
        <DateField
          error={errorOf('refundedOn')}
          hint={tied`Ukáže se na dokladu pod stavem.`}
          label="Datum vrácení peněz"
          max={today}
          name="refundedOn"
          value={typed('refundedOn', today.toString())}
        />
      </ActDialog>
    )
  }
}
