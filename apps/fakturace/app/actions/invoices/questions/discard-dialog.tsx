import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { routes } from '../../../routes.ts'
import { askedOnHref } from '../../../ui/asked-from.ts'
import { ActDialog } from './act-dialog.tsx'
import { InvoiceRecord } from './invoice-record.tsx'
import type { QuestionProps } from './question-props.ts'

/** _Smazat koncept_. Without a number it is named by its customer and amount. */
export function DiscardDialog(handle: Handle<QuestionProps>) {
  return () => {
    let { from, invoice } = handle.props
    let { id } = invoice
    return (
      <ActDialog
        action={routes.invoices.discard.href({ id })}
        backHref={askedOnHref(invoice, from)}
        from={from}
        isDestructive
        submitLabel="Smazat koncept"
        title="Smazat koncept?"
      >
        <InvoiceRecord invoice={invoice} />
        <DialogText>
          {tied`Koncept nemá číslo a nikde se nepočítá, takže po něm nic nezůstane.`}
        </DialogText>
      </ActDialog>
    )
  }
}
