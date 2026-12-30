import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { ByWidth } from '@vednemesicnik/ui/public/by-width/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { Metric } from '@vednemesicnik/ui/public/metric/component.tsx'
import { MetricLabel } from '@vednemesicnik/ui/public/metric-label/component.tsx'
import { MetricMeta } from '@vednemesicnik/ui/public/metric-meta/component.tsx'
import { MetricValue } from '@vednemesicnik/ui/public/metric-value/component.tsx'
import { Metrics } from '@vednemesicnik/ui/public/metrics/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { SearchField } from '@vednemesicnik/ui/public/search-field/component.tsx'
import { SEARCH_WHILE_TYPING_MARK } from '@vednemesicnik/ui/public/search-form.ts'
import { StateFilter } from '@vednemesicnik/ui/public/state-filter/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle } from 'remix/component'

import type { CustomerSummary } from '../../domain/customer.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { atCustomers, customers, customersFound, invoices } from '../../ui/public/plurals.ts'
import {
  CUSTOMER_FILTERS,
  type CustomerFilter,
  type CustomerListView,
  customersInView,
  listHref,
} from './customer-list-view.ts'
import { CustomerPhoneList } from './customer-phone-list.tsx'
import { CustomerTable } from './customer-table.tsx'

const FILTER_LABELS: Record<CustomerFilter, string> = {
  all: 'Všichni',
  owing: 'Zbývá zaplatit',
  'with-ico': 'S IČO',
  'without-ico': 'Bez IČO',
}

/** What the list has none of, by the choice that shows nobody. */
const NOBODY_LABELS: Record<CustomerFilter, string> = {
  all: tied`Zatím tu nejsou žádní odběratelé`,
  owing: tied`Nikomu ze seznamu nezbývá nic zaplatit`,
  'with-ico': tied`V seznamu není žádný odběratel s IČO`,
  'without-ico': tied`V seznamu není žádný odběratel bez IČO`,
}

/** Whom a search did not find, after _Pro „…“ se_. */
const NOT_FOUND_LABELS: Record<CustomerFilter, string> = {
  all: 'nenašel žádný odběratel',
  owing: 'nenašel nikdo, komu zbývá něco zaplatit',
  'with-ico': 'mezi odběrateli s IČO nikdo nenašel',
  'without-ico': 'mezi odběrateli bez IČO nikdo nenašel',
}

/* The field first and the filter after it in one row, which wraps on a phone (`4a`, `1w`). */
const toolbarStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '12px' })

/* `contents`, so the field and the filter share one row, though only the field is sent. */
const searchFormStyle = css({ display: 'contents' })
const searchFieldStyle = css({ flex: '1 1 240px', maxWidth: '420px', minWidth: 0 })

/* What was searched for may have no place to break. */
const typedTextStyle = css({ overflowWrap: 'anywhere' })

export type CustomerListPageProps = {
  editor: LayoutEditor
  /** Every customer, whatever the view shows. */
  summaries: readonly CustomerSummary[]
  view: CustomerListView
  /** The year of _Fakturováno_. */
  year: number
}

/** _Odběratelé_ (`4a`, `1w`). The figures are of everybody and stay put when the list is searched. */
export function CustomerListPage(handle: Handle<CustomerListPageProps>) {
  return () => {
    let { editor, summaries, view, year } = handle.props
    let shown = customersInView(summaries, view)
    let { filter, query } = view

    return (
      <Layout editor={editor} hasOwnHead section="customers" title="Odběratelé">
        <ListHeader>
          <PageTitle>Odběratelé</PageTitle>
          <ListHeaderAction>
            <ButtonLink href={routes.customers.new.href()}>Nový odběratel</ButtonLink>
          </ListHeaderAction>
        </ListHeader>
        {summaries.length === 0 ? (
          <EmptyState>
            <EmptyStateTitle>{NOBODY_LABELS.all}</EmptyStateTitle>
            <EmptyStateText>
              {tied`Až na nové faktuře vyberete odběratele ze seznamu, jeho údaje se doplní automaticky.`}
            </EmptyStateText>
          </EmptyState>
        ) : (
          <>
            <CustomerFigures summaries={summaries} year={year} />
            <div mix={toolbarStyle}>
              <form
                action={routes.customers.index.href()}
                method="get"
                mix={searchFormStyle}
                {...SEARCH_WHILE_TYPING_MARK}
              >
                <div mix={searchFieldStyle}>
                  <SearchField
                    label="Hledat odběratele"
                    name="q"
                    placeholder="Název, IČO nebo e-mail"
                    query={query}
                    resultText={query === '' ? '' : customers(shown.length)}
                  />
                </div>
                {/* After the field: before it, a change of the filter would draw the field anew. */}
                {filter === 'all' ? null : <input name="filter" type="hidden" value={filter} />}
              </form>
              <StateFilter
                items={CUSTOMER_FILTERS.map((item) => ({
                  href: listHref({ filter: item, query }),
                  isActive: item === filter,
                  label: FILTER_LABELS[item],
                }))}
                label="Odběratelé"
              />
            </div>
            {shown.length === 0 ? (
              <NobodyShown
                everywhereCount={customersInView(summaries, { filter: 'all', query }).length}
                view={view}
              />
            ) : (
              <ByWidth
                isBlock
                narrow={<CustomerPhoneList summaries={shown} />}
                wide={<CustomerTable summaries={shown} year={year} />}
              />
            )}
          </>
        )}
      </Layout>
    )
  }
}

function CustomerFigures(handle: Handle<{ summaries: readonly CustomerSummary[]; year: number }>) {
  return () => {
    let { summaries, year } = handle.props
    let outstanding = summaries.reduce((sum, summary) => sum + summary.outstanding, 0)
    let owingCount = customersInView(summaries, { filter: 'owing', query: '' }).length
    let invoiced = summaries.reduce((sum, summary) => sum + (summary.invoicedThisYear ?? 0), 0)
    let invoiceCount = summaries.reduce((sum, summary) => sum + summary.invoiceCountThisYear, 0)

    return (
      <Metrics>
        <Metric>
          <MetricLabel>Nezaplaceno celkem</MetricLabel>
          <MetricValue>{formatAmountWithCurrency(outstanding)}</MetricValue>
          <MetricMeta>{atCustomers(owingCount)}</MetricMeta>
        </Metric>
        <Metric>
          <MetricLabel>{`Fakturováno ${year}`}</MetricLabel>
          <MetricValue>{formatAmountWithCurrency(invoiced)}</MetricValue>
          <MetricMeta>{invoices(invoiceCount)}</MetricMeta>
        </Metric>
      </Metrics>
    )
  }
}

/** Why the list is empty, with the way to the customers the filter or the search leaves out. */
function NobodyShown(handle: Handle<{ everywhereCount: number; view: CustomerListView }>) {
  return () => {
    let {
      everywhereCount,
      view: { filter, query },
    } = handle.props

    if (query === '') {
      return (
        <EmptyState>
          <EmptyStateTitle>{NOBODY_LABELS[filter]}</EmptyStateTitle>
          <ButtonLink href={listHref({ filter: 'all', query: '' })} size="sm" variant="outline">
            Zobrazit všechny
          </ButtonLink>
        </EmptyState>
      )
    }

    let isElsewhere = everywhereCount > 0
    let isNowhere = filter !== 'all' && !isElsewhere

    return (
      <EmptyState>
        <EmptyStateTitle>
          <span mix={typedTextStyle}>
            {isNowhere
              ? tied`Ani v celém seznamu se pro „${query}“ nic nenašlo`
              : tied`Pro „${query}“ se ${NOT_FOUND_LABELS[filter]}`}
          </span>
        </EmptyStateTitle>
        {isElsewhere ? (
          <EmptyStateText>{tied`V celém seznamu ${customersFound(everywhereCount)}.`}</EmptyStateText>
        ) : null}
        {isElsewhere ? (
          <ButtonLink href={listHref({ filter: 'all', query })} size="sm" variant="outline">
            Hledat ve všech
          </ButtonLink>
        ) : (
          <ButtonLink href={listHref({ filter, query: '' })} size="sm" variant="outline">
            Zrušit hledání
          </ButtonLink>
        )}
      </EmptyState>
    )
  }
}
