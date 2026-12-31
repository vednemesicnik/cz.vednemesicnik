import { ByWidth } from '@vednemesicnik/ui/public/by-width/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { PhoneList } from '@vednemesicnik/ui/public/phone-list/component.tsx'
import { PhoneRow } from '@vednemesicnik/ui/public/phone-row/component.tsx'
import { PhoneRowAbout } from '@vednemesicnik/ui/public/phone-row-about/component.tsx'
import { PhoneRowActions } from '@vednemesicnik/ui/public/phone-row-actions/component.tsx'
import { PhoneRowFact } from '@vednemesicnik/ui/public/phone-row-fact/component.tsx'
import { PhoneRowFoot } from '@vednemesicnik/ui/public/phone-row-foot/component.tsx'
import { PhoneRowHead } from '@vednemesicnik/ui/public/phone-row-head/component.tsx'
import { PhoneRowTitle } from '@vednemesicnik/ui/public/phone-row-title/component.tsx'
import { PhoneRowValue } from '@vednemesicnik/ui/public/phone-row-value/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableActionsHeader } from '@vednemesicnik/ui/public/table-actions-header/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle } from 'remix/component'

import type { Customer } from '../../domain/customer.ts'
import { formatDate } from '../../domain/dates.ts'
import { correctionAddendum, type Invoice, settledTotal } from '../../domain/invoice.ts'
import { formatAmountWithCurrency, formatSigned } from '../../domain/public/money.ts'
import { isRecurrenceSource } from '../../domain/recurrence-form.ts'
import { routes } from '../../routes.ts'
import { InvoiceNumber } from '../../ui/invoice-number.tsx'
import { InvoiceRowActions } from '../../ui/invoice-row-actions/component.tsx'
import { InvoiceStateTag } from '../../ui/invoice-state-tag/component.tsx'
import { hasTermInList, InvoiceTerm } from '../../ui/invoice-term/component.tsx'
import { days, invoices as invoiceCount } from '../../ui/public/plurals.ts'

/*
 * With the gaps of 12 px and the row's 2 × 8 px, the minimums fit the page beside the panel at
 * 1024 px. There `⋯` stands under the longest act.
 */
const COLUMNS =
  'minmax(104px, 1fr) minmax(104px, 1fr) 84px 84px minmax(134px, 1.6fr) minmax(150px, 200px)'

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '4px' })

const summaryStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  margin: 0,
})

const amountStyle = css({ textAlign: 'right' })
const cellStyle = css({ minWidth: 0 })
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
  justifyContent: 'end',
})

export type CustomerInvoicesProps = {
  averageDaysToPay: number | null
  customer: Customer
  invoices: readonly Invoice[]
  today: Temporal.PlainDate
}

/** Every invoice of the customer, the newest first (`Odběratel 1a`, `1x`). */
export function CustomerInvoices(handle: Handle<CustomerInvoicesProps>) {
  return () => {
    let { averageDaysToPay, customer, invoices, today } = handle.props
    /* What arrived: an invoice paid in part counts with its part. */
    let paidTotal = invoices
      .filter((invoice) => invoice.status !== 'cancelled')
      .reduce((total, invoice) => total + settledTotal(invoice.payments), 0)

    return (
      <DetailSection>
        <div mix={headStyle}>
          <DetailSectionTitle>Faktury</DetailSectionTitle>
          <p mix={summaryStyle}>
            {tied`${invoiceCount(invoices.length)} · zaplaceno ${formatAmountWithCurrency(paidTotal)}`}
            {averageDaysToPay === null
              ? null
              : tied` · průměrná doba od vystavení do zaplacení ${days(averageDaysToPay)}`}
          </p>
        </div>
        <ByWidth
          isBlock
          narrow={<InvoicePhoneList customer={customer} invoices={invoices} today={today} />}
          wide={<InvoiceTable customer={customer} invoices={invoices} today={today} />}
        />
      </DetailSection>
    )
  }
}

type InvoicesProps = Omit<CustomerInvoicesProps, 'averageDaysToPay'>

function repeatHref(invoice: Invoice, customer: Customer): string | undefined {
  return customer.archived || !isRecurrenceSource(invoice)
    ? undefined
    : routes.customers.recurrence.fromInvoice.href({ id: customer.id, invoiceId: invoice.id })
}

function InvoiceTable(handle: Handle<InvoicesProps>) {
  return () => {
    let { customer, invoices, today } = handle.props
    return (
      <Table label="Faktury">
        <TableRow columns={COLUMNS} isHead>
          <span role="columnheader">Číslo</span>
          <span mix={amountStyle} role="columnheader">
            Částka
          </span>
          <span role="columnheader">Vystaveno</span>
          <span role="columnheader">Splatnost</span>
          <span role="columnheader">Stav</span>
          <TableActionsHeader />
        </TableRow>
        {invoices.map((invoice, index) => (
          <TableRow
            columns={COLUMNS}
            isLast={index === invoices.length - 1}
            isMuted={invoice.status === 'cancelled'}
            key={invoice.id}
          >
            <TableRowTitle
              href={routes.invoices.detail.href({ id: invoice.id })}
              title={<InvoiceNumber invoice={invoice} />}
            />
            <span mix={amountStyle} role="cell">
              <TabularFigure>{formatSigned(invoice.total, formatAmountWithCurrency)}</TabularFigure>
            </span>
            <span role="cell">
              {invoice.status === 'draft' ? (
                '—'
              ) : (
                <TabularFigure>{formatDate(invoice.issueDate)}</TabularFigure>
              )}
            </span>
            <span role="cell">
              <InvoiceTerm invoice={invoice} today={today} />
            </span>
            <span mix={cellStyle} role="cell">
              <InvoiceStateTag
                addendum={correctionAddendum(invoice, invoices)}
                invoice={invoice}
                isNumberShown
                today={today}
              />
            </span>
            <span mix={actionsStyle} role="cell">
              <InvoiceRowActions
                from={{ page: 'customer' }}
                invoice={invoice}
                repeatHref={repeatHref(invoice, customer)}
                today={today}
              />
            </span>
          </TableRow>
        ))}
      </Table>
    )
  }
}

function InvoicePhoneList(handle: Handle<InvoicesProps>) {
  return () => {
    let { customer, invoices, today } = handle.props
    return (
      <PhoneList aria-label="Faktury">
        {invoices.map((invoice) => (
          <PhoneRow isMuted={invoice.status === 'cancelled'} key={invoice.id}>
            <PhoneRowHead>
              <PhoneRowTitle href={routes.invoices.detail.href({ id: invoice.id })}>
                <InvoiceNumber invoice={invoice} />
              </PhoneRowTitle>
              <PhoneRowValue>{formatSigned(invoice.total, formatAmountWithCurrency)}</PhoneRowValue>
            </PhoneRowHead>
            <PhoneRowFoot>
              <PhoneRowAbout>
                <InvoiceStateTag
                  addendum={correctionAddendum(invoice, invoices)}
                  invoice={invoice}
                  isNumberShown
                  today={today}
                />
                {hasTermInList(invoice) ? (
                  <PhoneRowFact>
                    <InvoiceTerm invoice={invoice} isInSentence today={today} />
                  </PhoneRowFact>
                ) : null}
              </PhoneRowAbout>
              <PhoneRowActions>
                <InvoiceRowActions
                  from={{ page: 'customer' }}
                  invoice={invoice}
                  repeatHref={repeatHref(invoice, customer)}
                  today={today}
                />
              </PhoneRowActions>
            </PhoneRowFoot>
          </PhoneRow>
        ))}
      </PhoneList>
    )
  }
}
