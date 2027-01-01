import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionActions } from '@vednemesicnik/ui/public/detail-section-actions/component.tsx'
import { DetailSectionHead } from '@vednemesicnik/ui/public/detail-section-head/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { RecordList } from '@vednemesicnik/ui/public/record-list/component.tsx'
import { RecordRow } from '@vednemesicnik/ui/public/record-row/component.tsx'
import { RecordRowMeta } from '@vednemesicnik/ui/public/record-row-meta/component.tsx'
import { RecordRowNote } from '@vednemesicnik/ui/public/record-row-note/component.tsx'
import { RecordRowTag } from '@vednemesicnik/ui/public/record-row-tag/component.tsx'
import { RecordRowTitle } from '@vednemesicnik/ui/public/record-row-title/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle, RemixNode } from 'remix/component'

import type { Customer } from '../../../domain/customer.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { nextIssueOn, type RecurrencePlan } from '../../../domain/recurrence.ts'
import { routes } from '../../../routes.ts'
import type { LayoutEditor } from '../../../ui/layout-editor.ts'
import { CustomerBanners } from '../customer-banners.tsx'
import { CustomerLayout } from '../customer-layout.tsx'
import { ruleFacts, ruleTag, waitingText } from './rule-row-words.ts'
import { findSources } from './rule-sources.ts'
import { RuleStart } from './rule-start.tsx'
import { type RuleState, ruleState, ruleWaiting } from './rule-state.ts'

export type RulesPageProps = {
  customer: Customer
  /** The dialog over the page, at an address of its own. */
  dialog?: RemixNode
  editor: LayoutEditor
  invoices: readonly Invoice[]
  plans: readonly RecurrencePlan[]
  today: Temporal.PlainDate
}

type StatedPlan = { plan: RecurrencePlan; state: RuleState }

const LIVE_TITLE = tied`Aktivní a pozastavená pravidla`
const OVER_TITLE = tied`Skončená pravidla`

/** The running ones by the day of their next invoice, the paused ones after them. */
function byNextDay(today: Temporal.PlainDate) {
  return (left: StatedPlan, right: StatedPlan): number => {
    if (left.state !== right.state) return left.state === 'running' ? -1 : 1
    let leftDay = nextIssueOn(left.plan, today)
    let rightDay = nextIssueOn(right.plan, today)
    return leftDay === null || rightDay === null ? 0 : Temporal.PlainDate.compare(leftDay, rightDay)
  }
}

/**
 * _Opakování_ of a customer: what is issued by itself, when and for how much (`1z`), or how to begin
 * while there is no rule (`1f`).
 */
export function RulesPage(handle: Handle<RulesPageProps>) {
  return () => {
    let { customer, dialog, editor, invoices, plans, today } = handle.props
    let stated = plans.map((plan) => ({ plan, state: ruleState(plan, today) }))
    let live = stated
      .filter(({ state }) => state === 'running' || state === 'paused')
      .sort(byNextDay(today))
    let over = stated.filter(({ state }) => state === 'exhausted' || state === 'ended')

    return (
      <CustomerLayout
        current="recurrence"
        customer={customer}
        dialog={dialog}
        editor={editor}
        recurrenceCount={plans.length}
        title={tied`Opakování: ${customer.name}`}
      >
        {/* With no rule to speak of, the page of an archived customer says the archive by itself. */}
        {customer.archived && plans.length === 0 ? null : (
          <CustomerBanners customer={customer} plans={plans} today={today} />
        )}
        {plans.length === 0 ? (
          <RuleStart customer={customer} latest={findSources(invoices)[0] ?? null} />
        ) : (
          <>
            <DetailSection>
              <DetailSectionHead>
                <DetailSectionTitle>{LIVE_TITLE}</DetailSectionTitle>
                {customer.archived ? null : (
                  <DetailSectionActions>
                    <ButtonLink
                      href={routes.customers.recurrence.new.href({ id: customer.id })}
                      variant="outline"
                    >
                      Nové pravidlo
                    </ButtonLink>
                  </DetailSectionActions>
                )}
              </DetailSectionHead>
              {live.length === 0 ? (
                <EmptyStateText>
                  {tied`Tomuto odběrateli se teď žádné faktury nevystavují automaticky.`}
                </EmptyStateText>
              ) : (
                <RecordList aria-label={LIVE_TITLE}>
                  {live.map(({ plan, state }) => (
                    <RuleRow
                      customer={customer}
                      invoices={invoices}
                      key={plan.id}
                      plan={plan}
                      state={state}
                      today={today}
                    />
                  ))}
                </RecordList>
              )}
            </DetailSection>
            {over.length === 0 ? null : (
              <DetailSection>
                <DetailSectionTitle>{OVER_TITLE}</DetailSectionTitle>
                <RecordList aria-label={OVER_TITLE}>
                  {over.map(({ plan, state }) => (
                    <RuleRow
                      customer={customer}
                      invoices={invoices}
                      key={plan.id}
                      plan={plan}
                      state={state}
                      today={today}
                    />
                  ))}
                </RecordList>
              </DetailSection>
            )}
          </>
        )}
      </CustomerLayout>
    )
  }
}

type RuleRowProps = StatedPlan & Pick<RulesPageProps, 'customer' | 'invoices' | 'today'>

function RuleRow(handle: Handle<RuleRowProps>) {
  return () => {
    let { customer, invoices, plan, state, today } = handle.props
    let waiting = ruleWaiting(plan, invoices, today)
    let note = waitingText(waiting)
    let tag = ruleTag(state, waiting)

    return (
      <RecordRow href={routes.customers.recurrence.rule.href({ id: customer.id, planId: plan.id })}>
        <RecordRowTitle>{plan.name}</RecordRowTitle>
        <RecordRowMeta>
          {ruleFacts({ customer, invoices, plan, state, today })}
          {note === null ? null : <RecordRowNote>{note}</RecordRowNote>}
        </RecordRowMeta>
        {tag === null ? null : (
          <RecordRowTag>
            <StatusTag tone={tag.tone}>{tag.label}</StatusTag>
          </RecordRowTag>
        )}
      </RecordRow>
    )
  }
}
