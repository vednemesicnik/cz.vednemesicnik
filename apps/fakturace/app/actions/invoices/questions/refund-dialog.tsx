import { DialogRecord } from '@vednemesicnik/ui/public/dialog-record/component.tsx'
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

/** _Zapsat vrácení_ of the money a corrective document takes off its invoice (`7m`). */
export function RefundDialog(handle: Handle<QuestionProps & { today: Temporal.PlainDate }>) {
  return () => {
    let { from, invoice, refusal, today } = handle.props
    let { errorOf, typed } = readRefusal(refusal)
    let amount = formatAmountWithCurrency(correctionSize(invoice))
    return (
      <ActDialog
        action={routes.invoices.refund.href({ id: invoice.id })}
        backHref={askedOnHref(invoice, from)}
        from={from}
        isBodyFocused={refusal !== undefined}
        submitLabel="Zapsat vrácení"
        title={tied`Zapsat vrácení peněz`}
      >
        <DialogRecord name={invoice.customer.name}>
          {tied`Opravný doklad ${invoice.number ?? ''}`}
        </DialogRecord>
        <DialogText>{tied`Zápisem se peníze neodešlou.`}</DialogText>
        <RequiredLegend isOneField />
        <DateField
          error={errorOf('refundedOn')}
          hint={tied`Zapište, kdy jste odběrateli poslali ${amount}.`}
          label="Datum vrácení"
          max={today}
          name="refundedOn"
          value={typed('refundedOn', today.toString())}
        />
      </ActDialog>
    )
  }
}
