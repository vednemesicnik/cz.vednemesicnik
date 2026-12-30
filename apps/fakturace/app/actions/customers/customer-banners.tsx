import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { type Customer, missingBillingDetails } from '../../domain/customer.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { routes } from '../../routes.ts'
import { resumablePlans } from '../../ui/recurrence-labels.ts'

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
  today: Temporal.PlainDate
}

/**
 * What keeps the customer from being invoiced, first under the tabs and in the same words on each
 * of them (`1e`, `1t`). Which standing orders the archive paused is not kept, only that they are
 * paused, so that is all it says.
 */
export function CustomerBanners(handle: Handle<CustomerBannersProps>) {
  return () => {
    let { customer, plans, today } = handle.props

    if (customer.archived) {
      let pausedCount = resumablePlans(plans, today).length
      return (
        <Callout tone="info">
          <CalloutTitle>Odběratel je v archivu</CalloutTitle>
          {tied`Pokud ho chcete vybrat na nové faktuře, nejdřív ho vraťte z archivu.`}
          {pausedCount === 0
            ? null
            : pausedCount === 1
              ? tied` Pravidlo opakování zůstane i po vrácení odběratele pozastavené. Pokud ho chcete dál používat, znovu ho zapněte.`
              : tied` Pravidla opakování zůstanou i po vrácení odběratele pozastavená. Každé pravidlo, které chcete dál používat, zapněte zvlášť.`}
        </Callout>
      )
    }

    let missing = missingDetailsText(customer)
    if (missing === null) return null

    return (
      <Callout tone="warning">
        <CalloutTitle>{tied`Chybí ${missing}`}</CalloutTitle>
        {tied`K vystavení faktury je potřeba úplná adresa odběratele.`}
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
