import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { formatDate } from '../../domain/dates.ts'
import type { CorrectionAddendum, Invoice } from '../../domain/invoice.ts'
import { correctionAddendum, invoiceState, sendChannelLabel } from '../../domain/invoice.ts'
import { formatAmountWithCurrency, formatSigned } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import { InternalNotePanel } from '../../ui/internal-note.tsx'
import { invoiceActions } from '../../ui/invoice-actions.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { NoteIcon } from '../../ui/note-icon.tsx'
import { ghostButton, primaryButton, secondaryButton } from '../../ui/public/button.ts'
import { inputStyle } from '../../ui/public/input-style.ts'
import { invoices as invoiceCount } from '../../ui/public/plurals.ts'
import { RowActions } from '../../ui/row-actions.tsx'
import { Segmented } from '../../ui/segmented.tsx'
import { StatusChip } from '../../ui/status-chip.tsx'

/**
 * The overview: two figures, a filter, and the year's invoices.
 *
 * Design decisions worth not undoing:
 *
 * - two metrics, never three. A third turns an overview into a dashboard this
 *   association does not need, and percentage changes mean nothing at this volume.
 *   No card and no border around them either — space holds them together.
 * - the table has no vertical rules and its header is ordinary text rather than
 *   small caps.
 * - **exactly one row is tinted**: the invoice that has been issued and not sent.
 *   That is unfinished work nobody else is watching, and it is the one case where
 *   the design spends a row background. Nothing else is tinted by status — a
 *   cancelled invoice is dimmed and its amount struck, and it is never deleted.
 * - the "Odesláno" column carries *how* it went. Months later that is the only
 *   thing that explains why an invoice has no e-mail against it.
 * - an empty search never looks like an empty application. It says which filter hid
 *   the results and offers to drop it.
 */

export type InvoiceListFilter = 'all' | 'drafts' | 'issued' | 'unpaid'

export type InvoiceListSummary = {
  paidCount: number
  /** The month *Zaplaceno* counts, 1–12, or null when it counts the whole year. */
  paidMonth: number | null
  paidTotal: number
  unpaidCount: number
  unpaidTotal: number
}

/** The month after its preposition as one phrase, so no preposition is ever worked out. */
const PAID_IN_MONTH = [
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

const FILTER_LABELS: Record<InvoiceListFilter, string> = {
  all: 'Vše',
  drafts: 'Koncepty',
  issued: 'K odeslání',
  unpaid: 'Nezaplacené',
}

const FILTER_ORDER: InvoiceListFilter[] = ['all', 'drafts', 'issued', 'unpaid']

/** Joins the checkboxes in the table to the bulk form that follows it. */
const BULK_FORM_ID = 'bulk-actions'

const metricsStyle = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '52px',
  margin: '4px 0 24px',
})

const metricLabelStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-3xs)',
  lineHeight: 'var(--line-height-3xs)',
})

const metricValueStyle = css({
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-display-sm)',
  fontWeight: 600,
  letterSpacing: 'var(--tracking-tight)',
  lineHeight: 'var(--line-height-display-sm)',
  marginTop: '4px',
})

const metricCountStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const toolbarStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  marginBottom: '8px',
})

const searchFormStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '8px',
  marginLeft: 'auto',
})

const selectStyle = css({
  background: 'var(--color-surface-raised)',
  border: '1px solid var(--color-line-control)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-text)',
  font: 'inherit',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  minHeight: '36px',
  padding: '6px 10px',
})

const searchInputStyle = css({ width: '240px' })

/*
 * Amounts and dates must not wrap, so on a narrow window the table scrolls
 * sideways inside its own box rather than pushing the whole page wider.
 *
 * `overflow-x: auto` would also clip the row menus, which hang out of the last
 * cell — hence `overflow-y: visible`, which stops the scroll container from
 * trapping them vertically.
 */
const tableScrollStyle = css({ overflowX: 'auto', overflowY: 'visible' })

const tableStyle = css({
  borderCollapse: 'collapse',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  width: '100%',

  /* What a cell's or a row's own block takes over, though these selectors weigh more. */
  '@layer defaults': {
    '& th': { textAlign: 'start' },
    '& tbody tr:hover': { background: 'var(--color-row-hover)' },
  },

  '& th': {
    borderBottom: '1px solid var(--color-line-control)',
    color: 'var(--color-ink-faint)',
    fontSize: 'var(--font-size-xs)',
    fontWeight: 500,
    lineHeight: 'var(--line-height-xs)',
    padding: '10px',
  },

  '& td': {
    borderBottom: '1px solid var(--color-divider)',
    padding: '11px 10px',
    verticalAlign: 'middle',
  },
})

const numericStyle = css({ textAlign: 'end' })

/** The one row the design tints: issued, and still sitting here. */
const awaitingRowStyle = css({
  background: 'var(--color-warn-fill)',

  '&:hover': {
    background: 'var(--color-warn-fill)',
  },
})

/** A cancelled invoice stays in the list, quietened — only the amount is struck. */
const dimStyle = css({ opacity: 0.5 })

const struckStyle = css({ opacity: 0.5, textAlign: 'end', textDecoration: 'line-through' })

/*
 * `3a` and `3d`: a document with an internal note says so with a mark **inside the number's
 * own column**, right after the number — a column for a single state would cost every row a
 * width to carry a mark most of them do not have.
 */
const numberCellStyle = css({
  whiteSpace: 'nowrap',

  '& svg': {
    color: 'var(--color-ink-faint)',
    marginLeft: '5px',
    verticalAlign: '-1px',
  },
})

const draftNumberStyle = css({ color: 'var(--color-ink-soft)' })

const sentCellStyle = css({ whiteSpace: 'nowrap' })

const sentViaStyle = css({ color: 'var(--color-ink-soft)' })

const customerLinkStyle = css({
  color: 'inherit',
  textDecoration: 'none',

  '&:hover': {
    color: 'var(--color-accent-600)',
  },
})

const emptyStyle = css({
  border: '1px dashed var(--color-neutral-300)',
  borderRadius: 'var(--radius-lg)',
  padding: '26px',
  textAlign: 'center',
})

const emptyTitleStyle = css({
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-md)',
  marginBottom: '5px',
})

const emptyBodyStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: '0 auto 14px',
  maxWidth: '340px',
})

const emptyActionsStyle = css({
  display: 'flex',
  gap: '10px',
  justifyContent: 'center',
})

/* `2a` (21 Vytvoření faktury): no box and no sentence — the heading carries which of the
   two cases this is, set on the step the app keeps for an empty state's figure. */
const emptyYearStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  flexDirection: 'column',
  gap: '18px',
  maxWidth: '560px',
  paddingBlock: '32px',
})

const emptyYearTitleStyle = css({
  fontSize: 'var(--font-size-display-sm)',
  lineHeight: 'var(--line-height-display-sm)',
  margin: 0,
  textWrap: 'pretty',
})

const emptyYearActionsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '10px' })

/**
 * The bulk bar, shown by CSS alone when any row is ticked.
 *
 * `:has(input:checked)` is what makes selection work with scripting off — no
 * handler counts the boxes, the wrapper simply reveals the bar once one is ticked.
 * What that cannot do is the design's running total beside the count, which needs
 * arithmetic in the browser; it arrives with hydration. Only actions valid for
 * every possible selection are offered, since nothing here can compute the
 * intersection — which is also why nothing irreversible is in the bar at all.
 *
 * The checkboxes sit in the table and the form sits after it, joined by
 * `form="bulk-actions"` rather than by nesting. That is not a nicety: the row
 * actions are themselves forms, and a form inside a form is invalid HTML that
 * browsers resolve by silently dropping the inner one — which would take every row
 * action on the page with it.
 */
const bulkWrapStyle = css({
  '& [data-bulk-bar]': {
    display: 'none',
  },

  '&:has(input[name="selected"]:checked) [data-bulk-bar]': {
    display: 'flex',
  },
})

const bulkBarStyle = css({
  alignItems: 'center',
  background: 'var(--color-notice-bg)',
  borderRadius: 'var(--radius-lg)',
  bottom: '24px',
  boxShadow: 'var(--shadow-md)',
  color: 'var(--color-notice-ink)',
  fontSize: 'var(--font-size-xs)',
  gap: '14px',
  left: '50%',
  lineHeight: 'var(--line-height-xs)',
  padding: '11px 16px',
  position: 'fixed',
  transform: 'translateX(-50%)',
  zIndex: 10,
})

const bulkButtonStyle = css({ marginLeft: 'auto' })

const checkboxCellStyle = css({ width: '32px' })

const footerActionStyle = css({ marginTop: '20px' })

export type InvoiceListPageProps = {
  /** The corrective documents of the listed invoices, from any year — for *vrátit / doplatit*. */
  corrections: Invoice[]
  editor?: LayoutEditor
  filter: InvoiceListFilter
  /** The year's invoices, already filtered and searched. */
  invoices: Invoice[]
  orgName: string
  query: string
  summary: InvoiceListSummary
  today: Temporal.PlainDate
  /** Whether Nastavení holds everything issuing needs from the supplier. */
  isSupplierReady: boolean
  /** How many the year holds before the filter — tells the two empty states apart. */
  totalForYear: number
  year: number
  years: number[]
}

function listHref(year: number, filter: InvoiceListFilter, query: string): string {
  let params = new URLSearchParams({ year: String(year) })
  if (filter !== 'all') params.set('status', filter)
  if (query !== '') params.set('q', query)

  return `${routes.invoices.index.href()}?${params}`
}

export function InvoiceListPage(handle: Handle<InvoiceListPageProps>) {
  return () => {
    let {
      corrections,
      editor,
      filter,
      invoices,
      isSupplierReady,
      orgName,
      query,
      summary,
      today,
      totalForYear,
      year,
      years,
    } = handle.props

    /* The address this screen stands at, filter and search included. The internal note's panel
       posts it back as `from`, so a note written in the table lands on the table again when no
       script is running to save it in place. */
    let page = listHref(year, filter, query)

    return (
      <Layout
        actions={
          <a href={routes.invoices.new.href()} mix={primaryButton}>
            Nová faktura
          </a>
        }
        editor={editor}
        heading="Faktury"
        orgName={orgName}
        section="invoices"
        subtitle={`${orgName} · ${year}`}
        title="Přehled faktur"
      >
        <div mix={metricsStyle}>
          <Metric count={summary.unpaidCount} label="Nezaplaceno" total={summary.unpaidTotal} />
          <Metric
            count={summary.paidCount}
            label={
              summary.paidMonth === null
                ? `Zaplaceno v roce ${year}`
                : `Zaplaceno ${PAID_IN_MONTH[summary.paidMonth - 1]}`
            }
            total={summary.paidTotal}
          />
        </div>

        <div mix={toolbarStyle}>
          <Segmented
            label="Filtr faktur"
            options={FILTER_ORDER.map((option) => ({
              current: option === filter,
              href: listHref(year, option, query),
              label: FILTER_LABELS[option],
            }))}
          />

          {/*
            A GET form, so the year and the search land in the URL and the page can
            be reloaded, bookmarked and shared. The submit button is what makes it
            work without JavaScript — a `<select>` does not submit on change and a
            radio does not submit at all, which is also why the filter above is
            links rather than the design's radio group.
          */}
          <form action={routes.invoices.index.href()} method="get" mix={searchFormStyle}>
            {filter === 'all' ? null : <input name="status" type="hidden" value={filter} />}
            <select aria-label="Rok" mix={selectStyle} name="year">
              {years.map((option) => (
                <option key={option} selected={option === year} value={String(option)}>
                  {option}
                </option>
              ))}
            </select>
            <input
              aria-label="Hledat"
              mix={[inputStyle, searchInputStyle]}
              name="q"
              placeholder="Hledat odběratele nebo číslo"
              type="search"
              value={query}
            />
            <button mix={secondaryButton} type="submit">
              Zobrazit
            </button>
          </form>
        </div>

        {invoices.length === 0 ? (
          <EmptyState
            filter={filter}
            canFixSupplier={!isSupplierReady && editor?.isAdministrator === true}
            query={query}
            totalForYear={totalForYear}
            year={year}
            years={years}
          />
        ) : (
          <div mix={bulkWrapStyle}>
            <div mix={tableScrollStyle}>
              <table mix={tableStyle}>
                <thead>
                  <tr>
                    <th mix={checkboxCellStyle} />
                    <th>Číslo</th>
                    <th>Odběratel</th>
                    <th mix={numericStyle}>Částka</th>
                    <th>Vystaveno</th>
                    <th>Odesláno</th>
                    <th>Stav</th>
                    <th mix={numericStyle}>Akce</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <InvoiceRow
                      addendum={correctionAddendum(invoice, corrections)}
                      from={page}
                      invoice={invoice}
                      key={invoice.id}
                      today={today}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            <form
              action={routes.invoices.bulk.href()}
              data-bulk-bar=""
              id={BULK_FORM_ID}
              method="post"
              mix={bulkBarStyle}
            >
              <CsrfField />
              <span>Vybrané faktury</span>
              <button
                mix={[secondaryButton, bulkButtonStyle]}
                name="intent"
                type="submit"
                value="mark-paid"
              >
                Označit zaplacené
              </button>
            </form>
          </div>
        )}

        {/* Quiet and last: a maintenance action, not something the page is about. */}
        <form action={routes.invoices.matchPayments.href()} method="post" mix={footerActionStyle}>
          <CsrfField />
          <button mix={ghostButton} type="submit">
            Spárovat platby z banky
          </button>
        </form>
      </Layout>
    )
  }
}

type MetricProps = {
  count: number
  label: string
  total: number
}

function Metric(handle: Handle<MetricProps>) {
  return () => {
    let { count, label, total } = handle.props

    return (
      <div>
        <div mix={metricLabelStyle}>{label}</div>
        <div class="num" mix={metricValueStyle}>
          {formatAmountWithCurrency(total)}
        </div>
        <div mix={metricCountStyle}>{invoiceCount(count)}</div>
      </div>
    )
  }
}

type EmptyStateProps = {
  /** Something issuing needs is missing in Nastavení, and the person may fill it in. */
  canFixSupplier: boolean
  filter: InvoiceListFilter
  query: string
  totalForYear: number
  year: number
  years: number[]
}

function EmptyState(handle: Handle<EmptyStateProps>) {
  return () => {
    let { canFixSupplier, filter, query, totalForYear, year, years } = handle.props

    /*
     * A year with nothing in it is one of two cases, and `2a` / `10c` (20 Seznam faktur - prázdno, mezní obsah a rok), case 3,
     * give each its own heading and its own way on. `years` holds every year with an invoice plus
     * the current one, so when it holds nothing else there has never been an invoice at all.
     *
     * The first run offers the invoice, even with *Nová faktura* already in the head: it is the
     * only step there is. An empty year offers the nearest year that has invoices instead, and
     * Nastavení joins either only while issuing would still be refused, and only for somebody who may
     * open them.
     */
    if (totalForYear === 0) {
      let nearest = nearestOtherYear(years, year)

      return (
        <div mix={emptyYearStyle}>
          <h2 mix={emptyYearTitleStyle}>
            {nearest === null
              ? 'Zatím tu není žádná faktura'
              : `Za rok ${year} tu není žádná faktura`}
          </h2>
          <div mix={emptyYearActionsStyle}>
            {nearest === null ? (
              <a href={routes.invoices.new.href()} mix={primaryButton}>
                Nová faktura
              </a>
            ) : (
              <a href={listHref(nearest, 'all', '')} mix={primaryButton}>
                Přejít na {nearest}
              </a>
            )}
            {canFixSupplier ? (
              <a href={routes.settings.index.href()} mix={secondaryButton}>
                Doplnit údaje dodavatele
              </a>
            ) : null}
          </div>
        </div>
      )
    }

    return (
      <div mix={emptyStyle}>
        <div mix={emptyTitleStyle}>
          {query === ''
            ? 'Tomuto filtru neodpovídá žádná faktura'
            : `Hledání „${query}“ nic nenašlo`}
        </div>
        <p mix={emptyBodyStyle}>
          {filter === 'all'
            ? `Celkem za rok ${year}: ${invoiceCount(totalForYear)} — zkuste jiný výraz.`
            : `Filtr je nastavený na ${FILTER_LABELS[filter]} — celkem za rok ${year}: ${invoiceCount(totalForYear)}.`}
        </p>
        <div mix={emptyActionsStyle}>
          <a href={listHref(year, 'all', '')} mix={secondaryButton}>
            Zobrazit všechny faktury
          </a>
        </div>
      </div>
    )
  }
}

/** The year closest to `year` among the others, the newer one on a tie; null when there is none. */
function nearestOtherYear(years: readonly number[], year: number): number | null {
  let nearest: number | null = null

  for (let candidate of years) {
    if (candidate === year) continue
    let distance = Math.abs(candidate - year)
    let best = nearest === null ? Infinity : Math.abs(nearest - year)
    if (distance < best || (distance === best && nearest !== null && candidate > nearest)) {
      nearest = candidate
    }
  }

  return nearest
}

type InvoiceRowProps = {
  addendum: CorrectionAddendum | null
  /** This screen's own address, which a note saved without JavaScript comes back to. */
  from: string
  invoice: Invoice
  today: Temporal.PlainDate
}

function InvoiceRow(handle: Handle<InvoiceRowProps>) {
  return () => {
    let { addendum, from, invoice, today } = handle.props

    let state = invoiceState(invoice, today)
    let cancelled = state === 'cancelled'
    let draft = state === 'draft'
    let actions = invoiceActions(invoice, today, 'list')

    return (
      <tr mix={state === 'issued' ? awaitingRowStyle : null}>
        <td mix={checkboxCellStyle}>
          {/* Drafts have nothing a bulk action could do to them. */}
          {draft || cancelled ? null : (
            <input
              aria-label={`Vybrat fakturu ${invoice.number ?? ''}`}
              form={BULK_FORM_ID}
              name="selected"
              type="checkbox"
              value={invoice.id}
            />
          )}
        </td>
        {/*
          The note's own text is the tooltip, on the cell the drawing puts it on. The **icon**
          is a sign and not a control — it cannot be focused or pressed, and in a row it would
          collide with the row's actions. Editing has its own way in: the row's menu, whose
          `⋯` is the anchor (`Navigace a hlášky → Popover`).
        */}
        <td
          class="num"
          mix={[numberCellStyle, cancelled ? dimStyle : null]}
          title={
            invoice.internalNote === '' ? undefined : `Interní poznámka: ${invoice.internalNote}`
          }
        >
          {invoice.number === null ? <span mix={draftNumberStyle}>bez čísla</span> : invoice.number}
          {invoice.internalNote === '' ? null : <NoteIcon label="má interní poznámku" size={12} />}
        </td>
        <td mix={cancelled ? dimStyle : null}>
          <a href={routes.invoices.detail.href({ id: invoice.id })} mix={customerLinkStyle}>
            {invoice.customer.name}
          </a>
        </td>
        <td class="num" mix={cancelled ? struckStyle : numericStyle}>
          {formatSigned(invoice.total, formatAmountWithCurrency)}
        </td>
        <td class="num">{draft ? '—' : formatDate(invoice.issueDate)}</td>
        <td mix={sentCellStyle}>
          {invoice.sentOn === null ? (
            '—'
          ) : (
            <>
              <span class="num">{formatDate(invoice.sentOn)}</span>
              {invoice.sentVia === null || invoice.sentVia === 'email' ? null : (
                <span mix={sentViaStyle}> · {sendChannelLabel(invoice.sentVia)}</span>
              )}
            </>
          )}
        </td>
        <td>
          <StatusChip addendum={addendum} invoice={invoice} today={today} />
        </td>
        <td>
          <RowActions actions={actions} />
          {/* One panel per row, because one panel for the table would be fifty rows answering
              to one id — and the heading is what tells a floating panel which row it belongs
              to. Drawn only where the menu offers the note, so a cancelled document has
              neither. */}
          {actions.internalNote ? (
            <InternalNotePanel
              from={from}
              heading={`Faktura ${invoice.number ?? 'bez čísla'}`}
              invoice={invoice}
            />
          ) : null}
        </td>
      </tr>
    )
  }
}
