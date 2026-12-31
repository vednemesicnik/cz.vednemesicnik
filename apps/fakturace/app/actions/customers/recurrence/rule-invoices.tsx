import { ByWidth } from '@vednemesicnik/ui/public/by-width/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { PhoneList } from '@vednemesicnik/ui/public/phone-list/component.tsx'
import { PhoneRow } from '@vednemesicnik/ui/public/phone-row/component.tsx'
import { PhoneRowAbout } from '@vednemesicnik/ui/public/phone-row-about/component.tsx'
import { PhoneRowFact } from '@vednemesicnik/ui/public/phone-row-fact/component.tsx'
import { PhoneRowFoot } from '@vednemesicnik/ui/public/phone-row-foot/component.tsx'
import { PhoneRowHead } from '@vednemesicnik/ui/public/phone-row-head/component.tsx'
import { PhoneRowTitle } from '@vednemesicnik/ui/public/phone-row-title/component.tsx'
import { PhoneRowValue } from '@vednemesicnik/ui/public/phone-row-value/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle } from 'remix/component'

import { formatDate } from '../../../domain/dates.ts'
import { correctionAddendum, type Invoice, settledTotal } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import { routes } from '../../../routes.ts'
import { InvoiceStateTag } from '../../../ui/invoice-state-tag/component.tsx'
import { hasTermInList, InvoiceTerm } from '../../../ui/invoice-term/component.tsx'
import { issuedInvoices } from '../../../ui/public/plurals.ts'
import { InvoiceNumber } from '../../../ui/invoice-number.tsx'
import { noInvoicesText } from './rule-page-words.ts'
import { issuedByRule, type RuleState } from './rule-state.ts'
import { SectionHead, SectionLead } from './section-lead.tsx'

const COLUMNS =
  'minmax(88px, 1fr) minmax(104px, 1fr) minmax(84px, 1fr) minmax(84px, 1fr) minmax(200px, 1.8fr)'

const amountStyle = css({ textAlign: 'right' })
const cellStyle = css({ minWidth: 0 })

export type RuleInvoicesProps = {
  /** Every invoice of the customer, the newest first. */
  invoices: readonly Invoice[]
  plan: RecurrencePlan
  state: RuleState
  today: Temporal.PlainDate
}

/** What the rule has issued and whether it is paid, with the drafts it left (`1p`). */
export function RuleInvoices(handle: Handle<RuleInvoicesProps>) {
  return () => {
    let { invoices, plan, state, today } = handle.props
    let rows = invoices.filter((invoice) => invoice.recurrenceId === plan.id)
    let issued = issuedByRule(plan, invoices)
    /* What arrived: an invoice paid in part counts with its part. */
    let paidTotal = issued
      .filter((invoice) => invoice.status !== 'cancelled')
      .reduce((total, invoice) => total + settledTotal(invoice.payments), 0)

    return (
      <DetailSection>
        <SectionHead>
          <DetailSectionTitle>{tied`Faktury z tohoto pravidla`}</DetailSectionTitle>
          <SectionLead>
            {rows.length === 0
              ? noInvoicesText(plan, state, today)
              : tied`${issuedInvoices(issued.length)} · zaplaceno ${formatAmountWithCurrency(paidTotal)}`}
          </SectionLead>
        </SectionHead>
        {rows.length === 0 ? null : (
          <ByWidth
            isBlock
            narrow={<InvoicePhoneList all={invoices} rows={rows} today={today} />}
            wide={<InvoiceTable all={invoices} rows={rows} today={today} />}
          />
        )}
      </DetailSection>
    )
  }
}

type RowsProps = {
  /** The customer's invoices, which a corrective document is looked up in. */
  all: readonly Invoice[]
  rows: readonly Invoice[]
  today: Temporal.PlainDate
}

/** A draft says which date of the rule it was left for, since it has none of its own yet. */
function StateOfRow(
  handle: Handle<{ all: readonly Invoice[]; invoice: Invoice; today: Temporal.PlainDate }>,
) {
  return () => {
    let { all, invoice, today } = handle.props
    return invoice.status === 'draft' ? (
      <StatusTag detail={tied`Z termínu ${formatDate(invoice.issueDate)}`} tone="neutral">
        Koncept
      </StatusTag>
    ) : (
      <InvoiceStateTag
        addendum={correctionAddendum(invoice, all)}
        invoice={invoice}
        isNumberShown
        today={today}
      />
    )
  }
}

function InvoiceTable(handle: Handle<RowsProps>) {
  return () => {
    let { all, rows, today } = handle.props
    return (
      <Table label={tied`Faktury z tohoto pravidla`}>
        <TableRow columns={COLUMNS} isHead>
          <span role="columnheader">Číslo</span>
          <span mix={amountStyle} role="columnheader">
            Částka
          </span>
          <span role="columnheader">Vystaveno</span>
          <span role="columnheader">Splatnost</span>
          <span role="columnheader">Stav</span>
        </TableRow>
        {rows.map((invoice, index) => (
          <TableRow
            columns={COLUMNS}
            isLast={index === rows.length - 1}
            isMuted={invoice.status === 'cancelled'}
            key={invoice.id}
          >
            <TableRowTitle
              href={routes.invoices.detail.href({ id: invoice.id })}
              title={<InvoiceNumber invoice={invoice} />}
            />
            <span mix={amountStyle} role="cell">
              <TabularFigure>{formatAmountWithCurrency(invoice.total)}</TabularFigure>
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
              <StateOfRow all={all} invoice={invoice} today={today} />
            </span>
          </TableRow>
        ))}
      </Table>
    )
  }
}

function InvoicePhoneList(handle: Handle<RowsProps>) {
  return () => {
    let { all, rows, today } = handle.props
    return (
      <PhoneList aria-label={tied`Faktury z tohoto pravidla`}>
        {rows.map((invoice) => (
          <PhoneRow isMuted={invoice.status === 'cancelled'} key={invoice.id}>
            <PhoneRowHead>
              <PhoneRowTitle href={routes.invoices.detail.href({ id: invoice.id })}>
                <InvoiceNumber invoice={invoice} />
              </PhoneRowTitle>
              <PhoneRowValue>{formatAmountWithCurrency(invoice.total)}</PhoneRowValue>
            </PhoneRowHead>
            <PhoneRowFoot>
              <PhoneRowAbout>
                <StateOfRow all={all} invoice={invoice} today={today} />
                {hasTermInList(invoice) ? (
                  <PhoneRowFact>
                    <InvoiceTerm invoice={invoice} isInSentence today={today} />
                  </PhoneRowFact>
                ) : null}
              </PhoneRowAbout>
            </PhoneRowFoot>
          </PhoneRow>
        ))}
      </PhoneList>
    )
  }
}
