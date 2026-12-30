import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { type Customer, missingBillingDetails } from '../../domain/customer.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { routes } from '../../routes.ts'

const CZECH_LIST = new Intl.ListFormat('cs', { type: 'conjunction' })

/** _obec a PSČ_: the parts of the address an invoice still needs, or null when it has them all. */
export function missingDetailsText(customer: Customer): string | null {
  let missing = missingBillingDetails(customer)
  return missing.length === 0 ? null : CZECH_LIST.format(missing)
}

/** The same after a verb: _doplňte ulici, obec a PSČ_. The street alone changes its form. */
export function missingDetailsToFill(customer: Customer): string | null {
  return missingDetailsText(customer)?.replace('ulice', 'ulici') ?? null
}

export type CustomerBannersProps = {
  customer: Customer
  plans: readonly RecurrencePlan[]
}

/**
 * What keeps the customer from being invoiced, first under the tabs and in the same words on each
 * of them (`1e`, `1t`). Which standing orders the archive paused is not kept, only that they are
 * paused, so that is all it says.
 */
export function CustomerBanners(handle: Handle<CustomerBannersProps>) {
  return () => {
    let { customer, plans } = handle.props

    if (customer.archived) {
      let pausedCount = plans.filter((plan) => plan.ended === null).length
      return (
        <Callout tone="info">
          <CalloutTitle>Odběratel je v archivu.</CalloutTitle>
          {tied`Na nové faktuře ho můžete vybrat až po vrácení z archivu.`}
          {pausedCount === 0
            ? null
            : pausedCount === 1
              ? tied` Pozastavené pravidlo opakování se tím nezapne. Pokud ho chcete dál používat, znovu ho zapněte.`
              : tied` Pozastavená pravidla opakování se tím nezapnou. Každé zapněte zvlášť, pokud ho chcete dál používat.`}
        </Callout>
      )
    }

    let missing = missingDetailsText(customer)
    if (missing === null) return null

    return (
      <Callout tone="warning">
        <CalloutTitle>{tied`Chybí ${missing}`}</CalloutTitle>
        {tied`Bez celé adresy nejde tomuto odběrateli vystavit fakturu.`}
        <CalloutActions>
          <ButtonLink
            href={routes.customers.edit.href({ id: customer.id })}
            size="sm"
            variant="outline"
          >
            Doplnit údaje
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}
