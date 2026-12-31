import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle } from 'remix/component'

import { routes } from '../../routes.ts'
import {
  type InvoiceFilter,
  type InvoiceListView,
  invoiceListHref,
} from '../../ui/invoice-list-address.ts'
import { invoicesMatching } from '../../ui/public/plurals.ts'

const NO_INVOICES = tied`Zatím tu nejsou žádné faktury`

/** What the year has none of, by the filter that shows nothing. */
const NONE_LABELS: Record<InvoiceFilter, string> = {
  all: 'žádné faktury',
  drafts: 'žádné koncepty',
  issued: tied`žádné faktury k odeslání`,
  unpaid: 'žádné nezaplacené faktury',
}

/** Where a search found nothing, though among all the invoices of the year it would. */
const NOT_FOUND_LABELS: Record<Exclude<InvoiceFilter, 'all'>, string> = {
  drafts: tied`Mezi koncepty se nic nenašlo`,
  issued: tied`Mezi fakturami k odeslání se nic nenašlo`,
  unpaid: tied`Mezi nezaplacenými fakturami se nic nenašlo`,
}

const actionsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '8px' })

export type NoInvoicesYetProps = {
  /** Something about the association that issuing needs is missing, and the person may fill it in. */
  canFixSupplier: boolean
}

/** The very first run, before any invoice (`9e`). */
export function NoInvoicesYet(handle: Handle<NoInvoicesYetProps>) {
  return () => (
    <EmptyState>
      <EmptyStateTitle>{NO_INVOICES}</EmptyStateTitle>
      <div mix={actionsStyle}>
        <ButtonLink href={routes.invoices.new.href()} size="sm" variant="outline">
          Nová faktura
        </ButtonLink>
        {handle.props.canFixSupplier ? (
          <ButtonLink href={routes.settings.index.href()} size="sm" variant="outline">
            Doplnit údaje spolku
          </ButtonLink>
        ) : null}
      </div>
    </EmptyState>
  )
}

/** Where a search finds what it did not find in the view: among all the invoices of a year. */
export type FoundElsewhere = { count: number; year: number }

export type NoInvoicesShownProps = {
  elsewhere: FoundElsewhere | null
  view: InvoiceListView & { year: number }
}

/** Why the list is empty, with the way to the invoices the view leaves out (`9e`). */
export function NoInvoicesShown(handle: Handle<NoInvoicesShownProps>) {
  return () => {
    let { elsewhere, view } = handle.props
    let { filter, query, year } = view

    if (query === '') {
      return (
        <EmptyState>
          <EmptyStateTitle>{tied`V roce ${String(year)} nejsou ${NONE_LABELS[filter]}`}</EmptyStateTitle>
          <ButtonLink
            href={invoiceListHref({ ...view, filter: 'all', page: 1 })}
            size="sm"
            variant="outline"
          >
            Zobrazit všechny faktury
          </ButtonLink>
        </EmptyState>
      )
    }

    if (elsewhere === null) {
      return (
        <EmptyState>
          <EmptyStateTitle>{tied`Žádná faktura neodpovídá hledání`}</EmptyStateTitle>
          <ButtonLink
            href={invoiceListHref({ ...view, page: 1, query: '' })}
            size="sm"
            variant="outline"
          >
            Zrušit hledání
          </ButtonLink>
        </EmptyState>
      )
    }

    let isInOtherYear = elsewhere.year !== year
    return (
      <EmptyState>
        <EmptyStateTitle>
          {isInOtherYear || filter === 'all'
            ? tied`V roce ${String(year)} se nic nenašlo`
            : NOT_FOUND_LABELS[filter]}
        </EmptyStateTitle>
        <EmptyStateText>
          {tied`V roce ${String(elsewhere.year)} hledání ${invoicesMatching(elsewhere.count)}.`}
        </EmptyStateText>
        <ButtonLink
          href={invoiceListHref({ filter: 'all', page: 1, query, year: elsewhere.year })}
          size="sm"
          variant="outline"
        >
          {isInOtherYear
            ? tied`Zobrazit výsledky za rok ${String(elsewhere.year)}`
            : 'Zobrazit všechny výsledky'}
        </ButtonLink>
      </EmptyState>
    )
  }
}
