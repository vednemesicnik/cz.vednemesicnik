import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import type { Customer } from '../../domain/customer.ts'
import { routes } from '../../routes.ts'
import { missingDetailsToFill } from './customer-banners.tsx'
import { newInvoiceHref } from './customer-links.ts'

/**
 * In place of the invoices of a customer who has none, with the step the record allows (`Odběratel 1b`,
 * `1t`): the first invoice, or what it still needs. An archived customer has no step here.
 */
export function NoInvoices(handle: Handle<{ customer: Customer; hasPlans: boolean }>) {
  return () => {
    let { customer, hasPlans } = handle.props
    let title = <EmptyStateTitle>{tied`Tento odběratel zatím nemá žádnou fakturu`}</EmptyStateTitle>
    if (customer.archived) return <EmptyState>{title}</EmptyState>

    let missing = missingDetailsToFill(customer)
    let hasEmail = customer.email.trim() !== ''

    return (
      <EmptyState>
        {title}
        <EmptyStateText>
          {missing === null
            ? tied`Tady uvidíte faktury tohoto odběratele, stav plateb a částky po splatnosti.`
            : tied`Před vystavením faktury doplňte ${missing}.`}
          {hasPlans ? null : tied` Podle pravidla opakování se faktury vystavují automaticky.`}
          {hasEmail ? null : tied` Pro odeslání e-mailem stačí doplnit e-mail přímo na faktuře.`}
        </EmptyStateText>
        {missing === null ? (
          <ButtonLink href={newInvoiceHref(customer.id)} size="sm" variant="outline">
            Nová faktura
          </ButtonLink>
        ) : null}
        {hasPlans ? null : (
          <ButtonLink
            href={routes.customers.recurrence.index.href({ id: customer.id })}
            size="sm"
            variant="ghost"
          >
            Nastavit opakování
          </ButtonLink>
        )}
      </EmptyState>
    )
  }
}
