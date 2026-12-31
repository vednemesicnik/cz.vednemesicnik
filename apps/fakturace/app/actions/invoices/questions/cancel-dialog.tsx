import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { isSettled } from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import { askedOnHref } from '../../../ui/asked-from.ts'
import { ActDialog } from './act-dialog.tsx'
import { InvoiceRecord } from './invoice-record.tsx'
import type { QuestionProps } from './question-props.ts'
import { ReasonField } from './reason-field.tsx'
import { readRefusal } from './refusal.ts'
import { SettledCancelDialog } from './settled-cancel-dialog.tsx'

/** _Stornovat_, or what has to come first while the invoice holds a payment (`9h`). */
export function CancelDialog(handle: Handle<QuestionProps>) {
  return () => {
    let { from, invoice, refusal } = handle.props
    if (isSettled(invoice)) return <SettledCancelDialog from={from} invoice={invoice} />

    let { errorOf, typed } = readRefusal(refusal)
    let named = invoice.series === 'correction' ? 'opravný doklad' : 'fakturu'
    return (
      <ActDialog
        action={routes.invoices.cancel.href({ id: invoice.id })}
        backHref={askedOnHref(invoice, from)}
        from={from}
        isBodyFocused={refusal !== undefined}
        isDestructive
        submitLabel="Stornovat"
        title={tied`Stornovat ${named} ${invoice.number ?? ''}?`}
      >
        <InvoiceRecord invoice={invoice} isTermShown />
        <DialogText>
          {tied`Doklad zůstane v přehledu se stavem Storno a nedá se vrátit. Jeho číslo zůstává zabrané navždy a odběrateli se automaticky neposílá nic.`}
        </DialogText>
        <RequiredLegend isOneField />
        <ReasonField
          error={errorOf('reason')}
          hint={tied`Zůstane v historii dokladu.`}
          isRequired
          label="Důvod"
          name="reason"
          value={typed('reason', '')}
        />
      </ActDialog>
    )
  }
}
