import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import {
  ActionMenu,
  type ActionMenuItem,
  type ActionMenuItemTone,
} from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import type { Invoice } from '../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import { type InvoiceAction, invoiceActions } from '../invoice-actions.ts'
import { questionHref } from '../question-return.ts'

export type InvoiceRowActionsProps = {
  invoice: Invoice
  /** Where a standing order is set up after this invoice, on the page of a customer who can have one. */
  repeatHref?: string
  today: Temporal.PlainDate
}

/**
 * What an invoice's state asks for as a button, then `⋯` with everything else, in every row and
 * always in sight. Written inside `PhoneRowActions` or a cell of the table.
 */
export function InvoiceRowActions(handle: Handle<InvoiceRowActionsProps>) {
  return () => {
    let { invoice, repeatHref, today } = handle.props
    let { menu, primary } = invoiceActions(invoice, today, 'list')
    let duplicateHref = routes.invoices.duplicate.href({ id: invoice.id })
    let groups =
      repeatHref === undefined
        ? menu
        : menu.map((group) =>
            group.flatMap((action) =>
              action.post === duplicateHref
                ? [action, { href: repeatHref, label: tied`Nastavit opakování podle této faktury` }]
                : [action],
            ),
          )
    let draftName = tied`koncept na ${formatAmountWithCurrency(invoice.total)}`

    return (
      <>
        {primary === null ? null : (
          <MainAction
            action={primary}
            name={invoice.number === null ? ` ${draftName}` : `: ${invoice.number}`}
          />
        )}
        <ActionMenu
          items={menuItems(groups)}
          label={`Další akce ${invoice.number ?? `pro ${draftName}`}`}
          size="sm"
        />
      </>
    )
  }
}

function hrefOf(action: InvoiceAction & { href: string }): string {
  return action.asksFirst === true ? questionHref(action.href) : action.href
}

function hasHref(action: InvoiceAction): action is InvoiceAction & { href: string } {
  return action.href !== undefined
}

/** `name` is what the act is about, joined as it follows the label. */
function MainAction(handle: Handle<{ action: InvoiceAction; name: string }>) {
  return () => {
    let { action, name } = handle.props
    let label = action.short ?? action.label
    let accessibleLabel = `${label}${name}`

    return hasHref(action) ? (
      <ButtonLink aria-label={accessibleLabel} href={hrefOf(action)} size="sm" variant="outline">
        {label}
      </ButtonLink>
    ) : (
      <form action={action.post} method="post">
        <CsrfField />
        <PendingSubmit
          accessibleLabel={accessibleLabel}
          isLabelKept
          label={label}
          pendingLabel="Zpracovává se…"
          variant="outline"
        />
      </form>
    )
  }
}

/** The groups of the menu with a line between them. An item with a panel of its own has no place here. */
function menuItems(groups: readonly InvoiceAction[][]): ActionMenuItem[] {
  let csrfToken = getCsrfToken(getContext())
  return groups
    .map((group) =>
      group.flatMap((action): ActionMenuItem[] => {
        let tone: ActionMenuItemTone | undefined = action.danger === true ? 'danger' : undefined
        if (hasHref(action)) {
          let isDocument = action.isDownload === true
          return [{ href: hrefOf(action), isDocument, isSameTab: true, label: action.label, tone }]
        }
        return action.post === undefined
          ? []
          : [{ action: action.post, csrfToken, label: action.label, tone }]
      }),
    )
    .filter((items) => items.length > 0)
    .flatMap((items, index) => (index === 0 ? items : [{ isSeparator: true }, ...items]))
}
