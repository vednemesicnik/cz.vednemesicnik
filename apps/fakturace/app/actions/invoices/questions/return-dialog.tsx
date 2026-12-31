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

/** _Vrátit k opravě_ (`7f`): what is wrong, which the e-mail with the new version says too. */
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
          {tied`Odeslaná faktura je jinak zamčená, protože odběratel drží kopii. Tímhle se odemkne k úpravě. Číslo a datum vystavení zůstávají a doklad zůstane v „K opravě“, dokud nepůjde znovu ven.`}
        </DialogText>
        <RequiredLegend />
        <ReasonField
          error={errorOf('reason')}
          hint={tied`Skládá se z toho věta v e-mailu i zápis do historie.`}
          isRequired
          label="Co je na dokladu špatně"
          name="reason"
          value={typed('reason', '')}
        />
        <DateField
          error={errorOf('returnedOn')}
          label="Datum vrácení"
          max={today}
          name="returnedOn"
          value={typed('returnedOn', today.toString())}
        />
      </ActDialog>
    )
  }
}
