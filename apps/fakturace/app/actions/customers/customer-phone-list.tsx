import { PhoneList } from '@vednemesicnik/ui/public/phone-list/component.tsx'
import { PhoneRow } from '@vednemesicnik/ui/public/phone-row/component.tsx'
import { PhoneRowAbout } from '@vednemesicnik/ui/public/phone-row-about/component.tsx'
import { PhoneRowActions } from '@vednemesicnik/ui/public/phone-row-actions/component.tsx'
import { PhoneRowFoot } from '@vednemesicnik/ui/public/phone-row-foot/component.tsx'
import { PhoneRowHead } from '@vednemesicnik/ui/public/phone-row-head/component.tsx'
import { PhoneRowLate } from '@vednemesicnik/ui/public/phone-row-late/component.tsx'
import { PhoneRowTitle } from '@vednemesicnik/ui/public/phone-row-title/component.tsx'
import { PhoneRowValue } from '@vednemesicnik/ui/public/phone-row-value/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { type CustomerSummary, isReadyToInvoice, shortAddress } from '../../domain/customer.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import { days } from '../../ui/public/plurals.ts'
import { CustomerRowActions } from './customer-row-actions.tsx'

/**
 * The customers on a phone (`1w`): who, how much they owe and where they are. Without a debt there
 * is no amount at all, not even a dash, so a debtor stands out.
 */
export function CustomerPhoneList(handle: Handle<{ summaries: readonly CustomerSummary[] }>) {
  return () => (
    <PhoneList aria-label="Odběratelé">
      {handle.props.summaries.map((summary) => {
        let { customer, outstanding, overdue } = summary
        let address = shortAddress(customer)
        return (
          <PhoneRow key={customer.id}>
            <PhoneRowHead>
              <PhoneRowTitle href={routes.customers.detail.href({ id: customer.id })}>
                {customer.name}
              </PhoneRowTitle>
              {outstanding === 0 ? null : (
                <PhoneRowValue>{formatAmountWithCurrency(outstanding)}</PhoneRowValue>
              )}
            </PhoneRowHead>
            <PhoneRowFoot>
              <PhoneRowAbout>
                {overdue === null ? null : (
                  <PhoneRowLate>{tied`${days(overdue.days)} po splatnosti`}</PhoneRowLate>
                )}
                {outstanding > 0 && overdue === null ? <span>nezaplaceno</span> : null}
                {isReadyToInvoice(customer) ? null : (
                  <StatusTag tone="waiting">Chybí údaje</StatusTag>
                )}
                <span>{address === '' ? 'bez adresy' : address}</span>
              </PhoneRowAbout>
              <PhoneRowActions>
                <CustomerRowActions summary={summary} />
              </PhoneRowActions>
            </PhoneRowFoot>
          </PhoneRow>
        )
      })}
    </PhoneList>
  )
}
