import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableActionsHeader } from '@vednemesicnik/ui/public/table-actions-header/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle, type RemixNode } from 'remix/component'

import { type CustomerSummary, isReadyToInvoice, shortAddress } from '../../domain/customer.ts'
import { formatDate } from '../../domain/dates.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import { days } from '../../ui/public/plurals.ts'
import { CustomerRowActions } from './customer-row-actions.tsx'

/*
 * With the gaps of 12 px and the row's 2 × 8 px, the minimums fit the page beside the panel. The
 * actions hold _Poslat upomínku_ and `⋯` (`4a`).
 */
const COLUMNS =
  'minmax(150px, 2.4fr) 72px minmax(120px, 2.2fr) minmax(104px, 1fr) minmax(104px, 1fr) 84px 190px'

const amountStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
  minWidth: 0,
  textAlign: 'right',

  '&[data-owing]': { fontWeight: 'var(--font-weight-semibold)' },
})

const amountHeadStyle = css({ textAlign: 'right' })

/* `.vdm-phonerow__late` in a table's second line. */
const lateStyle = css({
  color: 'var(--state-problem-text)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const quietStyle = css({ color: 'var(--text-secondary)' })

const subStyle = css({
  color: 'var(--text-secondary)',
  display: 'block',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const cellStyle = css({ minWidth: 0 })

const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '8px',
  justifyContent: 'end',
})

const tagStyle = css({ display: 'block', marginTop: '3px' })

/** The customers from 768 px of the window up (`4a`). */
export function CustomerTable(
  handle: Handle<{ summaries: readonly CustomerSummary[]; year: number }>,
) {
  return () => {
    let { summaries, year } = handle.props
    return (
      <Table label="Odběratelé">
        <TableRow columns={COLUMNS} isHead>
          <span role="columnheader">Odběratel</span>
          <span role="columnheader">IČO</span>
          <span role="columnheader">E-mail</span>
          <span mix={amountHeadStyle} role="columnheader">
            Nezaplaceno
          </span>
          <span mix={amountHeadStyle} role="columnheader">
            {tied`Fakturováno ${String(year)}`}
          </span>
          <span role="columnheader">Poslední faktura</span>
          <TableActionsHeader />
        </TableRow>
        {summaries.map((summary, index) => (
          <CustomerRow
            isLast={index === summaries.length - 1}
            key={summary.customer.id}
            summary={summary}
          />
        ))}
      </Table>
    )
  }
}

/** A dash where there is nothing to say, which a figure or a word would claim. */
function Dash() {
  return () => <span mix={quietStyle}>—</span>
}

function CustomerRow(handle: Handle<{ isLast: boolean; summary: CustomerSummary }>) {
  return () => {
    let { isLast, summary } = handle.props
    let { customer, overdue } = summary
    let address = shortAddress(customer)

    return (
      <TableRow columns={COLUMNS} isLast={isLast}>
        <TableRowTitle
          href={routes.customers.detail.href({ id: customer.id })}
          sub={
            <>
              {address === '' ? 'bez adresy' : address}
              {isReadyToInvoice(customer) ? null : (
                <span mix={tagStyle}>
                  <StatusTag tone="waiting">Chybí údaje</StatusTag>
                </span>
              )}
            </>
          }
          title={customer.name}
        />
        <span role="cell">
          {customer.identificationNumber === '' ? (
            <Dash />
          ) : (
            <TabularFigure>{customer.identificationNumber}</TabularFigure>
          )}
        </span>
        <span mix={cellStyle} role="cell">
          {customer.email === '' ? <Dash /> : <EmailAddress email={customer.email} />}
        </span>
        <span data-owing={summary.outstanding > 0 ? '' : undefined} mix={amountStyle} role="cell">
          {summary.outstanding === 0 ? (
            <Dash />
          ) : (
            <TabularFigure>{formatAmountWithCurrency(summary.outstanding)}</TabularFigure>
          )}
          {overdue === null ? null : (
            <span mix={lateStyle}>{tied`${days(overdue.days)} po splatnosti`}</span>
          )}
        </span>
        <span mix={amountStyle} role="cell">
          <InvoicedThisYear amount={summary.invoicedThisYear} />
        </span>
        <span role="cell">
          <LastInvoice summary={summary} />
        </span>
        <span mix={actionsStyle} role="cell">
          <CustomerRowActions summary={summary} />
        </span>
      </TableRow>
    )
  }
}

/** Zero is an invoice that was cancelled; without any there is a dash. */
function InvoicedThisYear(handle: Handle<{ amount: number | null }>) {
  return () => {
    let { amount } = handle.props
    if (amount === null) return <Dash />
    let figure = <TabularFigure>{formatAmountWithCurrency(amount)}</TabularFigure>
    return amount === 0 ? <span mix={quietStyle}>{figure}</span> : figure
  }
}

function LastInvoice(handle: Handle<{ summary: CustomerSummary }>) {
  return (): RemixNode => {
    let { lastInvoiceCancelled, lastInvoiceOn } = handle.props.summary
    if (lastInvoiceOn === null) return <span mix={quietStyle}>nikdy</span>
    return (
      <>
        <TabularFigure>{formatDate(lastInvoiceOn)}</TabularFigure>
        {lastInvoiceCancelled ? <span mix={subStyle}>stornovaná</span> : null}
      </>
    )
  }
}
