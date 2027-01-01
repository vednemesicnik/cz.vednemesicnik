import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { DialogRecord } from '@vednemesicnik/ui/public/dialog-record/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { RadioTile } from '@vednemesicnik/ui/public/radio-tile/component.tsx'
import { RadioTileGroup } from '@vednemesicnik/ui/public/radio-tile-group/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle } from 'remix/component'

import { type Invoice, outstandingAmount, type Payment } from '../../../domain/invoice.ts'
import { formatAmount, formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { routes } from '../../../routes.ts'
import { askedOnHref, hrefFrom } from '../../../ui/asked-from.ts'
import { ActDialog } from './act-dialog.tsx'
import { DateField } from './date-field.tsx'
import { documentWords } from './document-words.ts'
import { PaymentMethodField } from './payment-method-field.tsx'
import type { QuestionProps } from './question-props.ts'
import { readRefusal } from './refusal.ts'

export type PaymentDialogProps = QuestionProps & {
  /** The payment being corrected; without one the dialog records a new one. */
  editing?: Payment
  today: Temporal.PlainDate
}

/* The field for another amount stands there once that is chosen, without a script too. */
const amountStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  '&:not(:has([value="other"]:checked)) > [data-field]': { display: 'none' },
})

const amountInputStyle = css({ maxWidth: '200px' })

/** What the whole amount is: all that is owed, without the payment being corrected. */
export function owedBeside(invoice: Invoice, editing?: Payment): number {
  let others = invoice.payments.filter((payment) => payment.id !== editing?.id)
  return outstandingAmount(invoice.total, others)
}

/** _Zapsat platbu_, and the correction of one that is recorded (`7g`). */
export function PaymentDialog(handle: Handle<PaymentDialogProps>) {
  return () => {
    let { editing, from, invoice, refusal, today } = handle.props
    let { errorOf, typed } = readRefusal(refusal)
    let { id } = invoice
    let owed = owedBeside(invoice, editing)
    let isWhole = editing === undefined || editing.amount === owed
    let amountError = errorOf('amount')
    /* A refused amount is shown whatever was chosen, since the whole one may be nothing by now. */
    let isOther =
      amountError !== undefined || typed('amountChoice', isWhole ? 'whole' : 'other') === 'other'
    let { genitive, nominative } = documentWords(invoice)
    let title = editing === undefined ? 'Zapsat platbu' : 'Upravit platbu'

    return (
      <ActDialog
        action={
          editing === undefined
            ? routes.invoices.markPaid.href({ id })
            : routes.invoices.editPayment.href({ id, paymentId: editing.id })
        }
        aside={
          editing === undefined ? undefined : (
            <Button
              formaction={hrefFrom(
                routes.invoices.removePayment.href({ id, paymentId: editing.id }),
                from,
              )}
              size="sm"
              type="submit"
              variant="ghost"
            >
              Odebrat platbu
            </Button>
          )
        }
        backHref={askedOnHref(invoice, from)}
        from={from}
        isBodyFocused={refusal !== undefined}
        submitLabel={editing === undefined ? 'Zapsat platbu' : 'Uložit změny'}
        title={tied`${title} ${genitive} ${invoice.number ?? ''}`}
      >
        <DialogRecord name={invoice.customer.name}>
          {editing === undefined
            ? tied`Zbývá zaplatit ${formatAmountWithCurrency(owed)}`
            : tied`Bez této platby zbývá zaplatit ${formatAmountWithCurrency(owed)}`}
        </DialogRecord>
        <RequiredLegend isOneField={!isOther} />
        <DateField
          error={errorOf('paidOn')}
          hint={tied`Podle tohoto data se platba započítá do příslušného měsíce v přehledu.`}
          label="Datum platby"
          max={today}
          name="paidOn"
          value={typed('paidOn', (editing?.on ?? today).toString())}
        />
        <div mix={amountStyle}>
          <FieldGroup>
            <FieldGroupLegend>Kolik přišlo?</FieldGroupLegend>
            <RadioTileGroup>
              <RadioTile checked={!isOther} name="amountChoice" value="whole">
                Celý zbytek
              </RadioTile>
              <RadioTile checked={isOther} name="amountChoice" value="other">
                Jiná částka
              </RadioTile>
            </RadioTileGroup>
          </FieldGroup>
          <Field error={amountError} id="act-amount">
            <FieldLabel>Částka v Kč</FieldLabel>
            <FieldInput
              autofocus={amountError === undefined ? undefined : true}
              inputmode="decimal"
              mix={amountInputStyle}
              name="amount"
              value={typed('amount', isWhole ? '' : formatAmount(editing?.amount ?? 0))}
            />
          </Field>
        </div>
        <PaymentMethodField chosen={typed('paymentMethod', editing?.method ?? 'bank')} />
        <DialogText>
          {tied`Pokud přišlo méně, ${nominative} dostane stav „Částečně“ a rozdíl zbývá doplatit. Pokud přišlo víc, dostane stav „Přeplaceno“.`}
        </DialogText>
      </ActDialog>
    )
  }
}
