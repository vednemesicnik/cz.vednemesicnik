import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { ByWidth } from '@vednemesicnik/ui/public/by-width/component.tsx'
import { FilterBar } from '@vednemesicnik/ui/public/filter-bar/component.tsx'
import { FilterBarSearch } from '@vednemesicnik/ui/public/filter-bar-search/component.tsx'
import { FilterMenu } from '@vednemesicnik/ui/public/filter-menu/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { Metric } from '@vednemesicnik/ui/public/metric/component.tsx'
import { MetricLabel } from '@vednemesicnik/ui/public/metric-label/component.tsx'
import { MetricMeta } from '@vednemesicnik/ui/public/metric-meta/component.tsx'
import { MetricValue } from '@vednemesicnik/ui/public/metric-value/component.tsx'
import { Metrics } from '@vednemesicnik/ui/public/metrics/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Pagination } from '@vednemesicnik/ui/public/pagination/component.tsx'
import { SearchField } from '@vednemesicnik/ui/public/search-field/component.tsx'
import { SEARCH_WHILE_TYPING_MARK } from '@vednemesicnik/ui/public/search-form.ts'
import { Selection } from '@vednemesicnik/ui/public/selection/component.tsx'
import { SelectionFilters } from '@vednemesicnik/ui/public/selection-filters/component.tsx'
import { StateFilter } from '@vednemesicnik/ui/public/state-filter/component.tsx'
import { css, type Handle, type RemixNode } from 'remix/component'

import type { Invoice } from '../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import {
  INVOICE_FILTERS,
  type InvoiceFilter,
  type InvoiceListView,
  invoiceListHref,
  invoiceListParameters,
} from '../../ui/invoice-list-address.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { invoices as invoiceCount } from '../../ui/public/plurals.ts'
import { InvoicePhoneList } from './invoice-phone-list.tsx'
import { InvoiceTable } from './invoice-table.tsx'
import type { InvoiceListSummary } from './invoices-in-view.ts'
import { type FoundElsewhere, NoInvoicesShown, NoInvoicesYet } from './no-invoices-listed.tsx'
import { InvoiceSelectionBar } from './public/invoice-selection-bar.tsx'

/** The month _Zaplaceno_ covers, after it. */
const IN_MONTH = [
  'v lednu',
  'v únoru',
  'v březnu',
  'v dubnu',
  'v květnu',
  'v červnu',
  'v červenci',
  'v srpnu',
  'v září',
  'v říjnu',
  'v listopadu',
  'v prosinci',
] as const

const FILTER_LABELS: Record<InvoiceFilter, string> = {
  all: 'Vše',
  drafts: 'Koncepty',
  issued: 'K odeslání',
  unpaid: 'Nezaplacené',
}

const SELECTION_FORM = 'invoice-selection'

/* `contents`, so the forms' boxes are laid out by what stands around them. */
const plainFormStyle = css({ display: 'contents' })
const selectionStyle = css({ gap: '16px' })
/* On a tablet the bar of the picked invoices takes two lines where the filters may take one. */
const filtersStyle = css({
  '@media (min-width: 768px) and (max-width: 999.98px)': { minHeight: '76px' },
})

/** The list's address with every part of it known. */
export type ShownInvoiceListView = InvoiceListView & { year: number }

export type InvoiceListPageProps = {
  /** The corrective documents of the listed invoices, from any year. */
  corrections: readonly Invoice[]
  /** The dialog over the page, at an address of its own. */
  dialog?: RemixNode
  editor: LayoutEditor
  /** Where a search that found nothing here finds something. */
  elsewhere: FoundElsewhere | null
  /** How many invoices the filter and the search leave, on every page. */
  foundCount: number
  /** The invoices of the page shown. */
  invoices: readonly Invoice[]
  /** Whether Settings hold everything about the association that issuing needs. */
  isSupplierReady: boolean
  pages: number
  /** The invoices picked under the question about them. */
  picked?: readonly string[]
  summary: InvoiceListSummary
  today: Temporal.PlainDate
  view: ShownInvoiceListView
  /** The years with an invoice, the newest first; none before the first invoice. */
  years: readonly number[]
}

/** _Faktury_ (`3a`, `1p`). The figures stay put when the list is filtered or searched. */
export function InvoiceListPage(handle: Handle<InvoiceListPageProps>) {
  return () => {
    let {
      corrections,
      dialog,
      editor,
      elsewhere,
      foundCount,
      invoices,
      isSupplierReady,
      pages,
      picked = [],
      summary,
      today,
      view,
      years,
    } = handle.props
    let { year } = view
    let isEmpty = years.length === 0
    let rows = { corrections, from: { page: 'list', view } as const, invoices, today }

    return (
      <Layout dialog={dialog} editor={editor} hasOwnHead section="invoices" title="Faktury">
        <ListHeader>
          <PageTitle>Faktury</PageTitle>
          <ListHeaderAction>
            <ButtonLink href={routes.invoices.new.href()}>Nová faktura</ButtonLink>
          </ListHeaderAction>
        </ListHeader>
        {years.length > 1 ? (
          <FilterBar>
            <YearFilter view={view} years={years} />
          </FilterBar>
        ) : null}
        {isEmpty ? null : <InvoiceFigures summary={summary} year={year} />}
        <Selection mix={selectionStyle}>
          {isEmpty ? null : (
            <SelectionFilters mix={filtersStyle}>
              <FilterBar>
                <Filters foundCount={foundCount} view={view} />
              </FilterBar>
            </SelectionFilters>
          )}
          {isEmpty ? (
            <NoInvoicesYet canFixSupplier={!isSupplierReady && editor.isAdministrator} />
          ) : foundCount === 0 ? (
            <NoInvoicesShown elsewhere={elsewhere} view={view} />
          ) : (
            <>
              <form
                action={routes.invoices.askMarkSelectedPaid.href()}
                data-rmx-reset-scroll="false"
                id={SELECTION_FORM}
                method="get"
                mix={plainFormStyle}
              >
                {invoiceListParameters(view).map(([name, value]) => (
                  <input key={name} name={name} type="hidden" value={value} />
                ))}
                <InvoiceSelectionBar formId={SELECTION_FORM} />
              </form>
              <ByWidth
                isBlock
                narrow={<InvoicePhoneList {...rows} />}
                wide={<InvoiceTable {...rows} formId={SELECTION_FORM} picked={picked} />}
              />
              <Pagination
                current={view.page}
                hrefOf={(page) => invoiceListHref({ ...view, page })}
                pages={pages}
                size="sm"
              />
            </>
          )}
        </Selection>
      </Layout>
    )
  }
}

/** The year of the figures and of the list under them (`10b`), always one. */
function YearFilter(handle: Handle<{ view: ShownInvoiceListView; years: readonly number[] }>) {
  return () => {
    let { view, years } = handle.props
    return (
      <FilterMenu
        items={years.map((year) => ({
          href: invoiceListHref({ ...view, page: 1, year }),
          isActive: year === view.year,
          label: String(year),
        }))}
        label="Rok"
      />
    )
  }
}

type FiltersProps = { foundCount: number; view: ShownInvoiceListView }

/** A filter chosen anew opens the first page of what it leaves. */
function Filters(handle: Handle<FiltersProps>) {
  return () => {
    let { foundCount, view } = handle.props
    let { filter, query } = view

    return (
      <>
        <form
          action={routes.invoices.index.href()}
          method="get"
          mix={plainFormStyle}
          {...SEARCH_WHILE_TYPING_MARK}
        >
          <FilterBarSearch>
            <SearchField
              label="Hledat fakturu"
              name="q"
              placeholder="Odběratel nebo číslo"
              query={query}
              resultText={query === '' ? '' : invoiceCount(foundCount)}
            />
          </FilterBarSearch>
          {/* After the field: before it, a change of the filter would draw the field anew. */}
          {invoiceListParameters({ ...view, page: 1, query: '' }).map(([name, value]) => (
            <input key={name} name={name} type="hidden" value={value} />
          ))}
        </form>
        <StateFilter
          items={INVOICE_FILTERS.map((item) => ({
            href: invoiceListHref({ ...view, filter: item, page: 1 }),
            isActive: item === filter,
            label: FILTER_LABELS[item],
          }))}
          label="Stav"
        />
      </>
    )
  }
}

function InvoiceFigures(handle: Handle<{ summary: InvoiceListSummary; year: number }>) {
  return () => {
    let {
      summary: { paidCount, paidMonth, paidTotal, unpaidCount, unpaidTotal },
      year,
    } = handle.props

    return (
      <Metrics>
        <Metric>
          <MetricLabel>Nezaplaceno</MetricLabel>
          <MetricValue>{formatAmountWithCurrency(unpaidTotal)}</MetricValue>
          <MetricMeta>{invoiceCount(unpaidCount)}</MetricMeta>
        </Metric>
        <Metric>
          <MetricLabel>
            {`Zaplaceno ${paidMonth === null ? `v roce ${year}` : (IN_MONTH[paidMonth - 1] ?? '')}`}
          </MetricLabel>
          <MetricValue>{formatAmountWithCurrency(paidTotal)}</MetricValue>
          <MetricMeta>{invoiceCount(paidCount)}</MetricMeta>
        </Metric>
      </Metrics>
    )
  }
}
