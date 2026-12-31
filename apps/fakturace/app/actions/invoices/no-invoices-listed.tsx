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
import { invoicesFound } from '../../ui/public/plurals.ts'

/** What the list has none of, by the filter that shows nothing. */
const NONE_LABELS: Record<InvoiceFilter, string> = {
  all: tied`Zatím tu není žádná faktura`,
  drafts: tied`Není tu žádný koncept`,
  issued: tied`Žádná faktura nečeká na odeslání`,
  unpaid: tied`Žádná faktura nečeká na zaplacení`,
}

/** What a search did not find, after _Pro „…“ se nenašel_ or _nenašla_. */
const NOT_FOUND_LABELS: Record<InvoiceFilter, string> = {
  all: 'nenašla žádná faktura',
  drafts: 'nenašel žádný koncept',
  issued: 'nenašla žádná faktura k odeslání',
  unpaid: 'nenašla žádná nezaplacená faktura',
}

const actionsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '8px' })

/* What was searched for may have no place to break. */
const typedTextStyle = css({ overflowWrap: 'anywhere' })

export type NoInvoicesYetProps = {
  /** Something about the association that issuing needs is missing, and the person may fill it in. */
  canFixSupplier: boolean
}

/** The very first run, before any invoice (`9e`). */
export function NoInvoicesYet(handle: Handle<NoInvoicesYetProps>) {
  return () => (
    <EmptyState>
      <EmptyStateTitle>{NONE_LABELS.all}</EmptyStateTitle>
      <div mix={actionsStyle}>
        <ButtonLink href={routes.invoices.new.href()} size="sm" variant="outline">
          Nová faktura
        </ButtonLink>
        {handle.props.canFixSupplier ? (
          <ButtonLink href={routes.settings.index.href()} size="sm" variant="outline">
            Doplnit údaje dodavatele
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
          <EmptyStateTitle>{NONE_LABELS[filter]}</EmptyStateTitle>
          <ButtonLink
            href={invoiceListHref({ ...view, filter: 'all', page: 1 })}
            size="sm"
            variant="outline"
          >
            Zobrazit všechny
          </ButtonLink>
        </EmptyState>
      )
    }

    let isInOtherYear = elsewhere !== null && elsewhere.year !== year
    let isNowhere = elsewhere === null && filter !== 'all'

    return (
      <EmptyState>
        <EmptyStateTitle>
          <span mix={typedTextStyle}>
            {isNowhere
              ? tied`Ani v celém seznamu se pro „${query}“ nic nenašlo`
              : isInOtherYear
                ? tied`Pro „${query}“ se v roce ${String(year)} nenašla žádná faktura`
                : tied`Pro „${query}“ se ${NOT_FOUND_LABELS[filter]}`}
          </span>
        </EmptyStateTitle>
        {elsewhere === null ? (
          <ButtonLink
            href={invoiceListHref({ ...view, page: 1, query: '' })}
            size="sm"
            variant="outline"
          >
            Zrušit hledání
          </ButtonLink>
        ) : (
          <>
            <EmptyStateText>
              {isInOtherYear
                ? tied`V roce ${String(elsewhere.year)} ${invoicesFound(elsewhere.count)}.`
                : tied`V celém seznamu ${invoicesFound(elsewhere.count)}.`}
            </EmptyStateText>
            <ButtonLink
              href={invoiceListHref({ filter: 'all', page: 1, query, year: elsewhere.year })}
              size="sm"
              variant="outline"
            >
              {isInOtherYear ? tied`Hledat v roce ${String(elsewhere.year)}` : 'Hledat ve všech'}
            </ButtonLink>
          </>
        )}
      </EmptyState>
    )
  }
}
