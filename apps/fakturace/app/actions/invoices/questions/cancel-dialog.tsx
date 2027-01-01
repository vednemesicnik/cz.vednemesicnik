import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { hasConfirmedPayment } from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import { askedOnHref } from '../../../ui/asked-from.ts'
import { ActDialog } from './act-dialog.tsx'
import { capitalized, documentWords } from './document-words.ts'
import { InvoiceRecord } from './invoice-record.tsx'
import type { QuestionProps } from './question-props.ts'
import { ReasonField } from './reason-field.tsx'
import { readRefusal } from './refusal.ts'
import { SettledCancelDialog } from './settled-cancel-dialog.tsx'

/** _Stornovat_, or what has to come first while the invoice holds a payment (`9h`). */
export function CancelDialog(handle: Handle<QuestionProps>) {
  return () => {
    let { from, invoice, refusal } = handle.props
    if (hasConfirmedPayment(invoice)) return <SettledCancelDialog from={from} invoice={invoice} />

    let { errorOf, typed } = readRefusal(refusal)
    let { accusative, nominative } = documentWords(invoice)
    let whose =
      invoice.series === 'correction'
        ? 'jeho číslo už žádný jiný doklad'
        : 'její číslo už žádná jiná faktura'
    return (
      <ActDialog
        action={routes.invoices.cancel.href({ id: invoice.id })}
        backHref={askedOnHref(invoice, from)}
        from={from}
        isBodyFocused={refusal !== undefined}
        isDestructive
        submitLabel="Stornovat"
        title={tied`Stornovat ${accusative} ${invoice.number ?? ''}?`}
      >
        <InvoiceRecord invoice={invoice} isTermShown />
        <DialogText>
          {tied`Storno nelze vzít zpět. ${capitalized(nominative)} zůstane v seznamu se stavem „Storno“ a ${whose} nedostane. Odběrateli se nic neodešle.`}
        </DialogText>
        <RequiredLegend isOneField />
        <ReasonField
          error={errorOf('reason')}
          hint={tied`Důvod zůstane v historii.`}
          isRequired
          label="Důvod storna"
          name="reason"
          value={typed('reason', '')}
        />
      </ActDialog>
    )
  }
}
