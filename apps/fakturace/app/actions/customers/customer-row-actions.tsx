import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ActionMenu } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import { type Customer, type CustomerSummary, isReadyToInvoice } from '../../domain/customer.ts'
import { routes } from '../../routes.ts'
import { newInvoiceHref, reminderHref } from './customer-links.ts'

type RowLink = { href: string; label: string }

const RESTORE = 'Vrátit z archivu'

/**
 * What the customer asks for first, then `⋯` with the rest of what the head of their page offers
 * (`4a`). Written inside `PhoneRowActions` or a cell of the table.
 */
export function CustomerRowActions(handle: Handle<{ summary: CustomerSummary }>) {
  return () => {
    let {
      summary: { customer, overdue },
    } = handle.props
    let invoiceToRemind = overdue?.toRemind?.id ?? null
    let remind =
      invoiceToRemind === null
        ? null
        : { href: reminderHref(invoiceToRemind), label: 'Poslat upomínku' }

    if (customer.archived) return <ArchivedActions customer={customer} remind={remind} />

    let edit = { href: routes.customers.edit.href({ id: customer.id }), label: 'Upravit' }
    let offered = isReadyToInvoice(customer)
      ? [{ href: newInvoiceHref(customer.id), label: 'Nová faktura' }, edit]
      : [{ ...edit, label: 'Doplnit údaje' }]
    let [main, ...rest] = remind === null ? offered : [remind, ...offered]

    return (
      <>
        {main === undefined ? null : <MainLink link={main} name={customer.name} />}
        <ActionMenu
          items={rest.map((link) => ({ ...link, isSameTab: true }))}
          label={menuLabel(customer)}
          size="sm"
        />
      </>
    )
  }
}

function menuLabel(customer: Customer): string {
  return `Další akce ${customer.name}`
}

function MainLink(handle: Handle<{ link: RowLink; name: string }>) {
  return () => {
    let {
      link: { href, label },
      name,
    } = handle.props
    return (
      <ButtonLink aria-label={`${label}: ${name}`} href={href} size="sm" variant="outline">
        {label}
      </ButtonLink>
    )
  }
}

/** In the archive there is only the way back, after the reminder of what is still owed. */
function ArchivedActions(handle: Handle<{ customer: Customer; remind: RowLink | null }>) {
  return () => {
    let { customer, remind } = handle.props
    let action = routes.customers.restore.href({ id: customer.id })

    if (remind !== null) {
      let csrfToken = getCsrfToken(getContext())
      return (
        <>
          <MainLink link={remind} name={customer.name} />
          <ActionMenu
            items={[{ action, csrfToken, label: RESTORE }]}
            label={menuLabel(customer)}
            size="sm"
          />
        </>
      )
    }
    return (
      <form action={action} method="post">
        <CsrfField />
        <PendingSubmit
          accessibleLabel={`${RESTORE}: ${customer.name}`}
          isLabelKept
          label={RESTORE}
          pendingLabel="Vrací se z archivu…"
          size="sm"
          variant="outline"
        />
      </form>
    )
  }
}
