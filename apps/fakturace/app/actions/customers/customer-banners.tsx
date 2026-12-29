import type { Handle } from 'remix/component'

import type { Customer } from '../../domain/customer.ts'
import { missingBillingDetails } from '../../domain/customer.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { routes } from '../../routes.ts'
import { secondaryButton } from '../../ui/public/button.ts'
import { rules } from '../../ui/recurrence-labels.ts'
import { alertBandStyle, bandActionStyle, warningBandStyle } from './bands.ts'

const CZECH_LIST = new Intl.ListFormat('cs', { type: 'conjunction' })

/**
 * The bands that are about the *customer*, so they stand on all of the customer's tabs.
 *
 * Every tab opens its content with this, and then adds whatever happened on that tab.
 * One component rather than the same paragraph pasted into three pages, because that is
 * exactly how the design's own `1e` and `1k` drifted into saying two different things
 * about one archived customer before anybody noticed.
 *
 * What belongs to a single tab stays in that tab: an unissued invoice is news about
 * Opakování, not about the customer.
 */

export type CustomerBannersProps = {
  customer: Customer
  /** Every rule of the customer. The band names how many the archive paused, never a rule. */
  plans: RecurrencePlan[]
}

export function CustomerBanners(handle: Handle<CustomerBannersProps>) {
  return () => {
    let { customer, plans } = handle.props
    // An ended rule is left as it is by the archive, and nobody can switch it on again.
    let pausedCount = plans.filter((plan) => plan.ended === null).length

    /*
     * One cause, one band. An archived customer cannot be invoiced whatever else is
     * missing from the record, so the missing-details band would be a second red line
     * about a door that is already shut — and the state tag beside the heading makes
     * the same choice for the same reason.
     */
    if (customer.archived) {
      return (
        <div mix={warningBandStyle}>
          <span>
            <strong>Archivovaný odběratel se nefakturuje.</strong>{' '}
            {pausedCount === 0 ? (
              'Nová faktura se založit nedá, historie zůstává celá. '
            ) : (
              <>
                Archivace pozastavila {rules(pausedCount)}, nová faktura se založit nedá. Historie
                zůstává celá.{' '}
              </>
            )}
            <em>Vrátit z archivu</em> ho vrátí do výběru na nové faktuře
            {pausedCount === 0
              ? '.'
              : ' — pozastavená pravidla se sama nerozjedou, každé je potřeba zapnout znovu.'}
          </span>
        </div>
      )
    }

    let missing = missingBillingDetails(customer)
    if (missing.length === 0) return null

    /*
     * Red, not the archive's amber: `1t` (40 Odběratel) and `04 Navigace a hlášky`'s banner card both draw
     * the missing-details band as the red block that holds the record's state. What is missing
     * is only ever the address — the customer form requires the name.
     */
    return (
      <div mix={alertBandStyle}>
        <span>
          <strong>Chybí {CZECH_LIST.format(missing)}.</strong> Bez celé adresy nejde tomuto
          odběrateli vystavit fakturu.
        </span>
        <a
          href={routes.customers.edit.href({ id: customer.id })}
          mix={[secondaryButton, bandActionStyle]}
        >
          Doplnit údaje
        </a>
      </div>
    )
  }
}
