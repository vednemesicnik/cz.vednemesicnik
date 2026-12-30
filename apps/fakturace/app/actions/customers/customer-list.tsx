import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { CustomerSummary } from '../../domain/customer.ts'
import { isReadyToInvoice, shortAddress } from '../../domain/customer.ts'
import { formatDate } from '../../domain/dates.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { primaryButton, rowActionButton, secondaryButton } from '../../ui/public/button.ts'
import { focusRing } from '../../ui/public/focus.ts'
import { inputStyle } from '../../ui/public/input-style.ts'
import { days, invoices as invoiceCount, records } from '../../ui/public/plurals.ts'
import { Segmented } from '../../ui/segmented.tsx'

/**
 * The customers list.
 *
 * The design's framing is what shapes every column: **this is not an address book,
 * it is a record of who owes us money.** So identity goes left — name with the
 * address quietly beneath it — and money goes right, with "Nezaplaceno" the only
 * column set in a heavier weight because it is the one anybody scans for.
 *
 * Three rules that look like details and are not:
 *
 * - a customer with no invoice shows **a dash, not a zero**. Zero is reserved for
 *   the case where an invoice existed and was cancelled — a different fact;
 * - days overdue are a quiet line under the amount, never folded into it;
 * - an incomplete record is **tagged, not rejected**. It carries "Chybí údaje" and
 *   cannot be invoiced until the address is there, but it is still a real record.
 *
 * There is no delete. A customer with history is archived, because the invoices
 * have to stay findable.
 */

export type CustomerFilter = 'all' | 'owing' | 'with-ico' | 'without-ico'

/* Named after the field, not after a legal form the record does not hold: an IČO belongs
   to a podnikající fyzická osoba as much as to a company, so "Organizace" would file one
   under the other (`Odběratel` 4a). */
const FILTER_LABELS: Record<CustomerFilter, string> = {
  all: 'Vše',
  owing: 'S nezaplaceným',
  'with-ico': 'S IČO',
  'without-ico': 'Bez IČO',
}

const FILTER_ORDER: CustomerFilter[] = ['all', 'owing', 'with-ico', 'without-ico']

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

const searchInputStyle = css({ width: '260px' })

const tableScrollStyle = css({ overflowX: 'auto', overflowY: 'visible' })

const tableStyle = css({
  borderCollapse: 'collapse',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  width: '100%',

  /* What a cell's own block takes over, though this selector weighs more. */
  '@layer defaults': {
    '& th': { textAlign: 'start' },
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
    verticalAlign: 'top',
  },

  '& tbody tr:hover': {
    background: 'var(--color-row-hover)',
  },
})

const numericStyle = css({ textAlign: 'end' })

const owingStyle = css({ fontWeight: 600, textAlign: 'end' })

/*
 * Outside, not inset: the wrapper around this table scrolls sideways
 * (`tableScrollStyle`) but never vertically, and the name sits well inside its cell's
 * padding, so there is no edge for the ring to be cut against.
 */
const nameLinkStyle = css({
  borderRadius: 'var(--radius-sm)',
  color: 'inherit',
  fontWeight: 500,
  textDecoration: 'none',

  '&:hover': {
    color: 'var(--color-accent-600)',
  },

  ...focusRing,
})

const addressStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  marginTop: '2px',
})

const overdueStyle = css({
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 400,
  lineHeight: 'var(--line-height-2xs)',
})

const mutedStyle = css({ color: 'var(--color-ink-soft)' })

const tagStyle = css({
  background: 'var(--color-warn-fill)',
  border: '1px solid var(--color-warn-line)',
  borderRadius: 'var(--radius-pill)',
  color: 'var(--color-warn-ink)',
  display: 'inline-block',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-2xs)',
  marginTop: '5px',
  padding: '3px 9px',
})

const actionsCellStyle = css({
  display: 'flex',
  gap: '6px',
  justifyContent: 'flex-end',
  whiteSpace: 'nowrap',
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

export type CustomerListPageProps = {
  editor?: LayoutEditor
  filter: CustomerFilter
  orgName: string
  query: string
  /** Already filtered and searched. */
  summaries: CustomerSummary[]
  /** Across everyone, not just what the filter left. */
  totalOutstanding: number
  totalInvoiced: number
  totalOwing: number
  totalInvoiceCount: number
  totalRecords: number
  year: number
}

function listHref(filter: CustomerFilter, query: string): string {
  let params = new URLSearchParams()
  if (filter !== 'all') params.set('filter', filter)
  if (query !== '') params.set('q', query)

  let search = params.toString()
  return search === ''
    ? routes.customers.index.href()
    : `${routes.customers.index.href()}?${search}`
}

export function CustomerListPage(handle: Handle<CustomerListPageProps>) {
  return () => {
    let {
      editor,
      filter,
      orgName,
      query,
      summaries,
      totalInvoiceCount,
      totalInvoiced,
      totalOutstanding,
      totalOwing,
      totalRecords,
      year,
    } = handle.props

    return (
      <Layout
        actions={
          <a href={routes.customers.new.href()} mix={primaryButton}>
            Nový odběratel
          </a>
        }
        editor={editor}
        heading="Odběratelé"
        orgName={orgName}
        section="customers"
        subtitle={`${records(totalRecords)} · ${invoiceCount(totalInvoiceCount)} celkem`}
        title="Odběratelé"
      >
        <div mix={metricsStyle}>
          <div>
            <div mix={metricLabelStyle}>Nezaplaceno celkem</div>
            <div class="num" mix={metricValueStyle}>
              {formatAmountWithCurrency(totalOutstanding)}
            </div>
            <div mix={metricCountStyle}>
              {totalOwing === 1 ? 'u 1 odběratele' : `u ${totalOwing} odběratelů`}
            </div>
          </div>
          <div>
            <div mix={metricLabelStyle}>Fakturováno {year}</div>
            <div class="num" mix={metricValueStyle}>
              {formatAmountWithCurrency(totalInvoiced)}
            </div>
            <div mix={metricCountStyle}>za všechny odběratele</div>
          </div>
        </div>

        <div mix={toolbarStyle}>
          <Segmented
            label="Filtr odběratelů"
            options={FILTER_ORDER.map((option) => ({
              current: option === filter,
              href: listHref(option, query),
              label: FILTER_LABELS[option],
            }))}
          />

          <form action={routes.customers.index.href()} method="get" mix={searchFormStyle}>
            {filter === 'all' ? null : <input name="filter" type="hidden" value={filter} />}
            <input
              aria-label="Hledat odběratele"
              mix={[inputStyle, searchInputStyle]}
              name="q"
              placeholder="Hledat název, IČO nebo e‑mail"
              type="search"
              value={query}
            />
            <button mix={secondaryButton} type="submit">
              Hledat
            </button>
          </form>
        </div>

        {summaries.length === 0 ? (
          <div mix={emptyStyle}>
            <div mix={emptyTitleStyle}>
              {query === ''
                ? 'Tomuto filtru neodpovídá žádný odběratel'
                : `Hledání „${query}“ nic nenašlo`}
            </div>
            <p mix={emptyBodyStyle}>
              Odběratel se tu objeví sám, jakmile mu vystavíte první fakturu — zakládat ho dopředu
              nemusíte.
            </p>
            <a href={listHref('all', '')} mix={secondaryButton}>
              Zobrazit všechny
            </a>
          </div>
        ) : (
          <div mix={tableScrollStyle}>
            <table mix={tableStyle}>
              <thead>
                <tr>
                  <th>Odběratel</th>
                  <th>IČO</th>
                  <th>E‑mail</th>
                  <th mix={numericStyle}>Nezaplaceno</th>
                  <th mix={numericStyle}>Fakturováno {year}</th>
                  <th>Poslední faktura</th>
                  <th mix={numericStyle}>Akce</th>
                </tr>
              </thead>
              <tbody>
                {summaries.map((summary) => (
                  <CustomerRow key={summary.customer.id} summary={summary} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Layout>
    )
  }
}

function CustomerRow(handle: Handle<{ summary: CustomerSummary }>) {
  return () => {
    let { summary } = handle.props
    let { customer } = summary

    let incomplete = !isReadyToInvoice(customer)
    let address = shortAddress(customer)

    return (
      <tr>
        <td>
          <a href={routes.customers.detail.href({ id: customer.id })} mix={nameLinkStyle}>
            {customer.name}
          </a>
          {/*
            The subtitle is the address and nothing else — legal form is not on the record
            and does not follow from a missing IČO (`Odběratel` 4a, `1t`). An empty one
            reads "bez adresy", which is the gap the "Chybí údaje" tag below is about.
          */}
          <div mix={addressStyle}>{address === '' ? 'bez adresy' : address}</div>
          {incomplete ? <span mix={tagStyle}>Chybí údaje</span> : null}
        </td>
        <td class="num" mix={customer.identificationNumber === '' ? mutedStyle : null}>
          {customer.identificationNumber === '' ? '—' : customer.identificationNumber}
        </td>
        <td mix={customer.email === '' ? mutedStyle : null}>
          {customer.email === '' ? '—' : customer.email}
        </td>
        <td mix={summary.outstanding === 0 ? numericStyle : owingStyle}>
          {summary.outstanding === 0 ? (
            <span mix={mutedStyle}>—</span>
          ) : (
            <>
              <span class="num">{formatAmountWithCurrency(summary.outstanding)}</span>
              {summary.overdueDays > 0 ? (
                <div mix={overdueStyle}>
                  <span class="num">{days(summary.overdueDays)}</span> po splatnosti
                </div>
              ) : null}
            </>
          )}
        </td>
        <td class="num" mix={numericStyle}>
          {/* A dash means "never invoiced"; a zero means "invoiced, then cancelled". */}
          {summary.invoicedThisYear === null ? (
            <span mix={mutedStyle}>—</span>
          ) : (
            <span mix={summary.invoicedThisYear === 0 ? mutedStyle : null}>
              {formatAmountWithCurrency(summary.invoicedThisYear)}
            </span>
          )}
        </td>
        <td>
          {summary.lastInvoiceOn === null ? (
            <span mix={mutedStyle}>nikdy</span>
          ) : (
            <>
              <span class="num">{formatDate(summary.lastInvoiceOn)}</span>
              {summary.lastInvoiceCancelled ? <div mix={addressStyle}>stornovaná</div> : null}
            </>
          )}
        </td>
        <td>
          <div mix={actionsCellStyle}>
            <PrimaryAction incomplete={incomplete} summary={summary} />
          </div>
        </td>
      </tr>
    )
  }
}

/**
 * One action per row, chosen by what the record needs: money owed asks for a
 * reminder, a half-filled record asks to be finished, anything else is ready to be
 * invoiced again.
 */
function PrimaryAction(handle: Handle<{ incomplete: boolean; summary: CustomerSummary }>) {
  return () => {
    let { incomplete, summary } = handle.props
    let { customer } = handle.props.summary

    if (summary.overdueDays > 0) {
      return (
        <a href={routes.customers.detail.href({ id: customer.id })} mix={rowActionButton}>
          Poslat upomínku
        </a>
      )
    }

    if (incomplete) {
      return (
        <a href={routes.customers.edit.href({ id: customer.id })} mix={rowActionButton}>
          Doplnit údaje
        </a>
      )
    }

    return (
      <a
        href={`${routes.invoices.new.href()}?customer=${encodeURIComponent(customer.id)}`}
        mix={rowActionButton}
      >
        Nová faktura
      </a>
    )
  }
}
