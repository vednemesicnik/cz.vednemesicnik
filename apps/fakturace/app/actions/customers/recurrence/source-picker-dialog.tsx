import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { RecordList } from '@vednemesicnik/ui/public/record-list/component.tsx'
import { RecordRow } from '@vednemesicnik/ui/public/record-row/component.tsx'
import { RecordRowMeta } from '@vednemesicnik/ui/public/record-row-meta/component.tsx'
import { RecordRowTitle } from '@vednemesicnik/ui/public/record-row-title/component.tsx'
import { SearchField } from '@vednemesicnik/ui/public/search-field/component.tsx'
import { SEARCH_WHILE_TYPING_MARK } from '@vednemesicnik/ui/public/search-form.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle } from 'remix/component'

import { formatDate } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { routes } from '../../../routes.ts'
import { invoices as invoiceCount } from '../../../ui/public/plurals.ts'

/* The rows scroll inside the dialog, so _Zpět_ stays in sight over a hundred invoices. */
const listStyle = css({ maxHeight: '340px', overflowY: 'auto' })

export type SourcePickerDialogProps = {
  backHref: string
  customerId: string
  /** What the search found, the newest first. */
  found: readonly Invoice[]
  query: string
}

/** `1g`: a row leads to the filled-in form, so nothing is confirmed here. */
export function SourcePickerDialog(handle: Handle<SourcePickerDialogProps>) {
  return () => {
    let { backHref, customerId, found, query } = handle.props
    let nothingFound = tied`Výrazu „${query}“ neodpovídá žádná faktura.`

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>Vybrat fakturu</DialogTitle>
        <DialogBody>
          <form
            action={routes.customers.recurrence.pick.href({ id: customerId })}
            method="get"
            {...SEARCH_WHILE_TYPING_MARK}
          >
            <SearchField
              hint={tied`Hledejte podle čísla faktury, částky nebo textu položky. Koncepty a storna se v seznamu nezobrazují.`}
              isFocused
              isLabelShown
              label="Hledat fakturu"
              name="q"
              query={query}
              resultText={found.length === 0 ? nothingFound : invoiceCount(found.length)}
            />
          </form>
          {found.length === 0 ? (
            <DialogText>{nothingFound}</DialogText>
          ) : (
            <RecordList aria-label="Faktury" mix={listStyle}>
              {found.map((invoice) => (
                <RecordRow
                  href={routes.customers.recurrence.fromInvoice.href({
                    id: customerId,
                    invoiceId: invoice.id,
                  })}
                  key={invoice.id}
                >
                  <RecordRowTitle>
                    {`${invoice.number ?? ''} · ${formatAmountWithCurrency(invoice.total)}`}
                  </RecordRowTitle>
                  <RecordRowMeta>
                    {`${formatDate(invoice.issueDate)} · ${invoice.items[0]?.description ?? ''}`}
                  </RecordRowMeta>
                </RecordRow>
              ))}
            </RecordList>
          )}
        </DialogBody>
        <DialogActions>
          <DialogCancel href={backHref}>Zpět</DialogCancel>
        </DialogActions>
      </Dialog>
    )
  }
}
