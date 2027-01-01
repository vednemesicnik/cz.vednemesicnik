import { PhoneList } from '@vednemesicnik/ui/public/phone-list/component.tsx'
import { PhoneRow } from '@vednemesicnik/ui/public/phone-row/component.tsx'
import { PhoneRowAbout } from '@vednemesicnik/ui/public/phone-row-about/component.tsx'
import { PhoneRowActions } from '@vednemesicnik/ui/public/phone-row-actions/component.tsx'
import { PhoneRowFact } from '@vednemesicnik/ui/public/phone-row-fact/component.tsx'
import { PhoneRowFoot } from '@vednemesicnik/ui/public/phone-row-foot/component.tsx'
import { PhoneRowHead } from '@vednemesicnik/ui/public/phone-row-head/component.tsx'
import { PhoneRowTitle } from '@vednemesicnik/ui/public/phone-row-title/component.tsx'
import { PhoneRowValue } from '@vednemesicnik/ui/public/phone-row-value/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { correctionAddendum } from '../../domain/invoice.ts'
import { formatAmountWithCurrency, formatSigned } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import { InvoiceNumber } from '../../ui/invoice-number.tsx'
import { InvoiceRowActions } from '../../ui/invoice-row-actions/component.tsx'
import { InvoiceStateTag } from '../../ui/invoice-state-tag/component.tsx'
import { hasTermInList, InvoiceTerm } from '../../ui/invoice-term/component.tsx'
import type { InvoiceRowsProps } from './invoice-table.tsx'
import { NoteMark } from './note-mark.tsx'

/** The invoices on a phone (`1p`), one by one: picking several belongs to the table. */
export function InvoicePhoneList(handle: Handle<InvoiceRowsProps>) {
  return () => {
    let { corrections, from, invoices, today } = handle.props
    return (
      <PhoneList aria-label="Faktury">
        {invoices.map((invoice) => (
          <PhoneRow isMuted={invoice.status === 'cancelled'} key={invoice.id}>
            <PhoneRowHead>
              <PhoneRowTitle href={routes.invoices.detail.href({ id: invoice.id })}>
                {invoice.customer.name}
              </PhoneRowTitle>
              <PhoneRowValue>{formatSigned(invoice.total, formatAmountWithCurrency)}</PhoneRowValue>
            </PhoneRowHead>
            <PhoneRowFoot>
              <PhoneRowAbout>
                <InvoiceStateTag
                  addendum={correctionAddendum(invoice, corrections)}
                  invoice={invoice}
                  isNumberShown
                  today={today}
                />
                <PhoneRowFact>
                  <InvoiceNumber invoice={invoice} />
                  <NoteMark invoice={invoice} />
                  {hasTermInList(invoice) ? (
                    <>
                      {tied` · `}
                      <InvoiceTerm invoice={invoice} isInSentence today={today} />
                    </>
                  ) : null}
                </PhoneRowFact>
              </PhoneRowAbout>
              <PhoneRowActions>
                <InvoiceRowActions from={from} invoice={invoice} today={today} />
              </PhoneRowActions>
            </PhoneRowFoot>
          </PhoneRow>
        ))}
      </PhoneList>
    )
  }
}
