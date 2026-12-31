import { DialogRecord } from '@vednemesicnik/ui/public/dialog-record/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldSelect } from '@vednemesicnik/ui/public/field-select/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { amountOutstanding, WRITE_OFF_REASONS } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { routes } from '../../../routes.ts'
import { askedOnHref } from '../../../ui/asked-from.ts'
import { ActDialog } from './act-dialog.tsx'
import { DateField } from './date-field.tsx'
import { capitalized, documentWords } from './document-words.ts'
import type { QuestionProps } from './question-props.ts'
import { readRefusal } from './refusal.ts'

/**
 * _Odepsat_ (`7e`). No reason is chosen in advance, since it says something about the customer. The
 * field for a reason of one's own stands there from the start, so the dialog never changes height.
 */
export function WriteOffDialog(handle: Handle<QuestionProps & { today: Temporal.PlainDate }>) {
  return () => {
    let { from, invoice, refusal, today } = handle.props
    let { errorOf, typed } = readRefusal(refusal)
    let chosen = typed('reason', '')
    let { genitive, nominative } = documentWords(invoice)
    let focusedOn = (field: string) => (errorOf(field) === undefined ? undefined : true)
    return (
      <ActDialog
        action={routes.invoices.writeOff.href({ id: invoice.id })}
        backHref={askedOnHref(invoice, from)}
        from={from}
        isBodyFocused={refusal !== undefined}
        submitLabel="Odepsat"
        title={tied`Odepsat nezaplacenou částku u ${genitive} ${invoice.number ?? ''}?`}
      >
        <DialogRecord name={invoice.customer.name}>
          {tied`Zbývá zaplatit ${formatAmountWithCurrency(amountOutstanding(invoice))}`}
        </DialogRecord>
        <DialogText>
          {tied`${capitalized(nominative)} dostane stav „Nedobytná“. Dlužná částka se přestane počítat do nezaplacených faktur. Číslo i částka na ${invoice.series === 'correction' ? 'opravném dokladu' : 'faktuře'} zůstanou stejné. Odběrateli se nic neodešle. Odpis lze vzít zpět.`}
        </DialogText>
        <RequiredLegend />
        <Field error={errorOf('reason')} id="act-reason" isRequired>
          <FieldLabel>Důvod odpisu</FieldLabel>
          <FieldSelect autofocus={focusedOn('reason')} name="reason">
            <option selected={chosen === ''} value="">
              Vyberte důvod…
            </option>
            {WRITE_OFF_REASONS.map((reason) => (
              <option key={reason} selected={chosen === reason} value={reason}>
                {reason}
              </option>
            ))}
          </FieldSelect>
        </Field>
        <Field
          error={errorOf('customReason')}
          hint={tied`Vyplňte jen při volbě „Jiný důvod“. Do historie se pak uloží váš text.`}
          id="act-customReason"
        >
          <FieldLabel>Vlastní důvod</FieldLabel>
          <FieldInput
            autofocus={focusedOn('customReason')}
            name="customReason"
            value={typed('customReason', '')}
          />
        </Field>
        <DateField
          error={errorOf('writtenOffOn')}
          hint={tied`U ${genitive} se zobrazí rok odpisu.`}
          label="Datum odpisu"
          max={today}
          name="writtenOffOn"
          value={typed('writtenOffOn', today.toString())}
        />
      </ActDialog>
    )
  }
}
