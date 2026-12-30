import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { PersonName } from '@vednemesicnik/ui/public/person-name/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle, type RemixNode } from 'remix/component'

import type { Customer } from '../../../domain/customer.ts'
import { dayOf, formatDate } from '../../../domain/dates.ts'
import type { Settings } from '../../../domain/invoice.ts'
import {
  type RecurrenceAudit,
  type RecurrencePlan,
  upcomingIssueDates,
} from '../../../domain/recurrence.ts'
import { authorName } from '../../../ui/author-name.ts'
import { periodLabel } from '../../../ui/recurrence-labels.ts'
import { capitalized } from '../capitalized.ts'
import { customerSectionsStyle } from '../customer-sections-style.ts'
import { NoValue } from '../no-value.tsx'
import { dueText, endText, OUTCOMES, SHORT_MONTH } from './rule-page-words.ts'
import type { RuleState } from './rule-state.ts'

/* Two short sections beside the long one. */
const stackStyle = css({ display: 'flex', flexDirection: 'column', gap: '28px', minWidth: 0 })

/* Past the 28th, some month is too short for the day. */
const LAST_DAY_OF_EVERY_MONTH = 28

export type RuleFactsProps = {
  customer: Customer
  personNames: PersonNames
  plan: RecurrencePlan
  settings: Settings
  state: RuleState
  today: Temporal.PlainDate
}

/** Everything the rule holds but its items, to be read (`4e`). */
export function RuleFacts(handle: Handle<RuleFactsProps>) {
  return () => {
    let { customer, personNames, plan, settings, state, today } = handle.props
    let { detail, label } = OUTCOMES[plan.outcome]
    let upcoming = state === 'running' ? upcomingIssueDates(plan, today, 3) : []

    return (
      <div mix={customerSectionsStyle}>
        <DetailSection>
          <DetailSectionTitle>{tied`Kdy a co se vytvoří`}</DetailSectionTitle>
          <DetailRows>
            <Fact label="Četnost">{capitalized(periodLabel(plan.period))}</Fact>
            <Fact label={plan.outcome === 'draft' ? 'První koncept' : 'První vystavení'}>
              <TabularFigure>{formatDate(plan.startsOn)}</TabularFigure>
              {plan.startsOn.day > LAST_DAY_OF_EVERY_MONTH ? <span>{SHORT_MONTH}</span> : null}
            </Fact>
            <Fact label={tied`V každém termínu`}>
              <span>{label}</span>
              <span>{detail}</span>
            </Fact>
            <Fact label="Konec opakování">{endText(plan.end)}</Fact>
            {upcoming.length === 0 ? null : (
              <Fact label="Další termíny">
                <TabularFigure>{upcoming.map(formatDate).join(' · ')}</TabularFigure>
              </Fact>
            )}
          </DetailRows>
        </DetailSection>
        <div mix={stackStyle}>
          <DetailSection>
            <DetailSectionTitle>Obsah faktury</DetailSectionTitle>
            <DetailRows>
              <Fact label="Číslo objednávky">
                {plan.orderNumber === '' ? <NoValue>Žádné</NoValue> : plan.orderNumber}
              </Fact>
              <Fact label="Splatnost">{dueText(customer, settings)}</Fact>
            </DetailRows>
          </DetailSection>
          <DetailSection>
            <DetailSectionTitle>{tied`Založení a změny pravidla`}</DetailSectionTitle>
            <DetailRows>
              <Fact label="Založení">
                <Stamp audit={plan.created} personNames={personNames} />
              </Fact>
              <Fact label="Poslední změna">
                <Stamp audit={plan.updated} personNames={personNames} />
              </Fact>
            </DetailRows>
          </DetailSection>
        </div>
      </div>
    )
  }
}

function Fact(handle: Handle<{ children?: RemixNode; label: string }>) {
  return () => (
    <DetailRow>
      <DetailRowLabel>{handle.props.label}</DetailRowLabel>
      <DetailRowValue>{handle.props.children}</DetailRowValue>
    </DetailRow>
  )
}

function Stamp(handle: Handle<{ audit: RecurrenceAudit | null; personNames: PersonNames }>) {
  return () => {
    let { audit, personNames } = handle.props
    if (audit === null) return <NoValue>Nezaznamenáno</NoValue>
    return (
      <span>
        <TabularFigure>{formatDate(dayOf(audit.at))}</TabularFigure>
        {' · '}
        <PersonName {...authorName(audit.by, personNames)} />
      </span>
    )
  }
}
