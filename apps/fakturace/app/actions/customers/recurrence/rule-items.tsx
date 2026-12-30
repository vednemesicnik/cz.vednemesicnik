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
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle } from 'remix/component'

import type { Customer } from '../../../domain/customer.ts'
import {
  formatAmountWithCurrency,
  formatQuantity,
  type Hellers,
  lineTotal,
} from '../../../domain/public/money.ts'
import {
  nextIssueOn,
  planTotal,
  type RecurrenceItem,
  type RecurrencePlan,
  recurringItems,
} from '../../../domain/recurrence.ts'
import { itemsText } from './rule-page-words.ts'
import { SectionHead, SectionLead } from './section-lead.tsx'

const COLUMNS = 'minmax(0, 1fr) 72px 44px 112px 112px'

const numberStyle = css({ textAlign: 'right' })
const totalLabelStyle = css({ color: 'var(--text-secondary)', gridColumn: '1 / -2' })
const totalStyle = css({ fontWeight: 'var(--font-weight-semibold)', textAlign: 'right' })

export type RuleItemsProps = {
  customer: Pick<Customer, 'rounding'>
  plan: RecurrencePlan
  today: Temporal.PlainDate
}

type Line = Omit<RecurrenceItem, 'position'> & { position: number; total: Hellers }

/** The items as they will stand on the next invoice, or as they are written once there is none. */
export function RuleItems(handle: Handle<RuleItemsProps>) {
  return () => {
    let { customer, plan, today } = handle.props
    let next = nextIssueOn(plan, today)
    let lines: Line[] =
      next === null
        ? plan.items.map((item) => ({ ...item, total: lineTotal(item.quantity, item.unitPrice) }))
        : recurringItems(plan, next)
    let lead = itemsText(plan, next)

    return (
      <DetailSection>
        <SectionHead>
          <DetailSectionTitle>Položky</DetailSectionTitle>
          {lead === null ? null : <SectionLead>{lead}</SectionLead>}
        </SectionHead>
        <ByWidth
          isBlock
          narrow={<ItemPhoneList lines={lines} />}
          wide={<ItemTable lines={lines} total={planTotal(plan, customer.rounding)} />}
        />
      </DetailSection>
    )
  }
}

function ItemTable(handle: Handle<{ lines: readonly Line[]; total: Hellers }>) {
  return () => {
    let { lines, total } = handle.props
    return (
      <Table label="Položky">
        <TableRow columns={COLUMNS} isHead>
          <span role="columnheader">Popis</span>
          <span mix={numberStyle} role="columnheader">
            Množství
          </span>
          <span role="columnheader">MJ</span>
          <span mix={numberStyle} role="columnheader">
            {tied`Cena za MJ`}
          </span>
          <span mix={numberStyle} role="columnheader">
            Celkem
          </span>
        </TableRow>
        {lines.map((line) => (
          <TableRow columns={COLUMNS} key={line.position}>
            <TableRowTitle title={line.description} />
            <span mix={numberStyle} role="cell">
              <TabularFigure>{formatQuantity(line.quantity)}</TabularFigure>
            </span>
            <span role="cell">{line.unit}</span>
            <span mix={numberStyle} role="cell">
              <TabularFigure>{formatAmountWithCurrency(line.unitPrice)}</TabularFigure>
            </span>
            <span mix={numberStyle} role="cell">
              <TabularFigure>{formatAmountWithCurrency(line.total)}</TabularFigure>
            </span>
          </TableRow>
        ))}
        <TableRow columns={COLUMNS} isLast>
          <span aria-colspan={4} mix={totalLabelStyle} role="cell">
            {tied`Celkem za jednu fakturu`}
          </span>
          <span mix={totalStyle} role="cell">
            <TabularFigure>{formatAmountWithCurrency(total)}</TabularFigure>
          </span>
        </TableRow>
      </Table>
    )
  }
}

/** What one invoice comes to stands among the figures over the page. */
function ItemPhoneList(handle: Handle<{ lines: readonly Line[] }>) {
  return () => (
    <PhoneList aria-label="Položky">
      {handle.props.lines.map((line) => (
        <PhoneRow key={line.position}>
          <PhoneRowHead>
            <PhoneRowTitle>{line.description}</PhoneRowTitle>
            <PhoneRowValue>{formatAmountWithCurrency(line.total)}</PhoneRowValue>
          </PhoneRowHead>
          <PhoneRowFoot>
            <PhoneRowAbout>
              <PhoneRowFact>
                {tied`${`${formatQuantity(line.quantity)} ${line.unit}`.trim()} × ${formatAmountWithCurrency(line.unitPrice)}`}
              </PhoneRowFact>
            </PhoneRowAbout>
          </PhoneRowFoot>
        </PhoneRow>
      ))}
    </PhoneList>
  )
}
