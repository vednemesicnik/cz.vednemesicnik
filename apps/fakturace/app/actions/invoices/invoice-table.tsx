import { SelectionCheck } from '@vednemesicnik/ui/public/selection-check/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableActionsHeader } from '@vednemesicnik/ui/public/table-actions-header/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import { css, type Handle } from 'remix/component'

import {
  amountOutstanding,
  correctionAddendum,
  type Invoice,
  isOutstanding,
} from '../../domain/invoice.ts'
import { formatAmountWithCurrency, formatSigned } from '../../domain/public/money.ts'
import { routes } from '../../routes.ts'
import type { AskedFrom } from '../../ui/asked-from.ts'
import { InvoiceNumber } from '../../ui/invoice-number.tsx'
import { InvoiceRowActions } from '../../ui/invoice-row-actions/component.tsx'
import { InvoiceStateTag } from '../../ui/invoice-state-tag/component.tsx'
import { InvoiceTerm } from '../../ui/invoice-term/component.tsx'
import { NoteMark } from './note-mark.tsx'
import { OWED_ATTRIBUTE, SELECTED_FIELD } from './public/selected-field.ts'

/*
 * With the gaps of 12 px and the row's 2 × 8 px, the minimums fit the page beside the panel at
 * 1024 px. There `⋯` stands under the longest act.
 */
const COLUMNS =
  '16px 104px minmax(90px, 2fr) minmax(94px, 1fr) 84px minmax(114px, 1.4fr) minmax(146px, 190px)'

const amountStyle = css({ textAlign: 'right' })
const cellStyle = css({ minWidth: 0 })
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
  justifyContent: 'end',
})

export type InvoiceRowsProps = {
  /** The corrective documents of these invoices, for what they leave open. */
  corrections: readonly Invoice[]
  from: AskedFrom
  invoices: readonly Invoice[]
  today: Temporal.PlainDate
}

export type InvoiceTableProps = InvoiceRowsProps & {
  /** The form the picked invoices are sent by. */
  formId: string
  /** The invoices picked under the question about them. */
  picked: readonly string[]
}

/** The invoices from 768 px of the window up (`3a`). Only one that is owed can be picked. */
export function InvoiceTable(handle: Handle<InvoiceTableProps>) {
  return () => {
    let { corrections, formId, from, invoices, picked, today } = handle.props
    return (
      <Table label="Faktury">
        <TableRow columns={COLUMNS} isHead>
          <span role="columnheader">
            <span class="vdm-sr-only">Výběr</span>
          </span>
          <span role="columnheader">Číslo</span>
          <span role="columnheader">Odběratel</span>
          <span mix={amountStyle} role="columnheader">
            Částka
          </span>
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
            <span role="cell">
              {isOutstanding(invoice) ? (
                <SelectionCheck
                  {...{ [OWED_ATTRIBUTE]: String(amountOutstanding(invoice)) }}
                  defaultChecked={picked.includes(invoice.id)}
                  form={formId}
                  label={`Vybrat fakturu ${invoice.number ?? ''}`}
                  name={SELECTED_FIELD}
                  value={invoice.id}
                />
              ) : null}
            </span>
            <span role="cell">
              <InvoiceNumber invoice={invoice} />
              <NoteMark invoice={invoice} />
            </span>
            <TableRowTitle
              href={routes.invoices.detail.href({ id: invoice.id })}
              title={invoice.customer.name}
            />
            <span mix={amountStyle} role="cell">
              <TabularFigure>{formatSigned(invoice.total, formatAmountWithCurrency)}</TabularFigure>
            </span>
            <span role="cell">
              <InvoiceTerm invoice={invoice} today={today} />
            </span>
            <span mix={cellStyle} role="cell">
              <InvoiceStateTag
                addendum={correctionAddendum(invoice, corrections)}
                invoice={invoice}
                isNumberShown
                today={today}
              />
            </span>
            <span mix={actionsStyle} role="cell">
              <InvoiceRowActions from={from} invoice={invoice} today={today} />
            </span>
          </TableRow>
        ))}
      </Table>
    )
  }
}
