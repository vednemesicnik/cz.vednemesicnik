import { ActionMenu } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import type { Handle } from 'remix/component'

import { type CustomerSummary, isReadyToInvoice } from '../../domain/customer.ts'
import { routes } from '../../routes.ts'
import { newInvoiceHref, reminderHref } from './customer-links.ts'

type RowAction = { href: string; label: string }

/**
 * What the customer asks for first, then `⋯` with the rest of what the head of their page offers
 * (`4a`). Written inside `PhoneRowActions` or a cell of the table.
 */
export function CustomerRowActions(handle: Handle<{ summary: CustomerSummary }>) {
  return () => {
    let {
      summary: { customer, overdue },
    } = handle.props
    let { main, rest } = rowActions(customer, overdue?.toRemind?.id ?? null)

    return (
      <>
        <ButtonLink
          aria-label={`${main.label}: ${customer.name}`}
          href={main.href}
          size="sm"
          variant="outline"
        >
          {main.label}
        </ButtonLink>
        <ActionMenu
          items={rest.map((action) => ({ ...action, isSameTab: true }))}
          label={`Další akce ${customer.name}`}
          size="sm"
        />
      </>
    )
  }
}

function rowActions(
  customer: CustomerSummary['customer'],
  invoiceToRemind: string | null,
): { main: RowAction; rest: RowAction[] } {
  let editHref = routes.customers.edit.href({ id: customer.id })
  let create = { href: newInvoiceHref(customer.id), label: 'Nová faktura' }
  let edit = { href: editHref, label: 'Upravit' }

  if (invoiceToRemind !== null) {
    let remind = { href: reminderHref(invoiceToRemind), label: 'Poslat upomínku' }
    return { main: remind, rest: isReadyToInvoice(customer) ? [create, edit] : [edit] }
  }
  return isReadyToInvoice(customer)
    ? { main: create, rest: [edit] }
    : { main: { href: editHref, label: 'Doplnit údaje' }, rest: [] }
}
