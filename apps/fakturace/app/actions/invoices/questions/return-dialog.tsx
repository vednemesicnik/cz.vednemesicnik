import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { routes } from '../../../routes.ts'
import { askedOnHref } from '../../../ui/asked-from.ts'
import { ActDialog } from './act-dialog.tsx'
import { DateField } from './date-field.tsx'
import type { QuestionProps } from './question-props.ts'
import { ReasonField } from './reason-field.tsx'
import { readRefusal } from './refusal.ts'

/** _Vrátit k opravě_ (`7f`): what is wrong, which the e-mail says too when the invoice is sent again. */
export function ReturnDialog(handle: Handle<QuestionProps & { today: Temporal.PlainDate }>) {
  return () => {
    let { from, invoice, refusal, today } = handle.props
    let { errorOf, typed } = readRefusal(refusal)
    return (
      <ActDialog
        action={routes.invoices.returnForCorrection.href({ id: invoice.id })}
        backHref={askedOnHref(invoice, from)}
        from={from}
        isBodyFocused={refusal !== undefined}
        submitLabel="Vrátit k opravě"
        title={tied`Vrátit fakturu ${invoice.number ?? ''} k opravě?`}
      >
        <DialogText>
          {tied`Fakturu budete moct upravit. Číslo i datum vystavení zůstanou stejné. Dokud fakturu znovu neodešlete, bude mít stav „K opravě“.`}
        </DialogText>
        <RequiredLegend />
        <ReasonField
          error={errorOf('reason')}
          hint={tied`Text se uloží do historie a při opětovném odeslání faktury se objeví v e-mailu odběrateli.`}
          isRequired
          label={tied`Co je na faktuře špatně?`}
          name="reason"
          value={typed('reason', '')}
        />
        <DateField
          error={errorOf('returnedOn')}
          hint={tied`Uveďte den, kdy odběratel fakturu vrátil.`}
          label="Datum vrácení"
          max={today}
          name="returnedOn"
          value={typed('returnedOn', today.toString())}
        />
      </ActDialog>
    )
  }
}
