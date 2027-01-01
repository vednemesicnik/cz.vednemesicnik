import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { Metric } from '@vednemesicnik/ui/public/metric/component.tsx'
import { MetricLabel } from '@vednemesicnik/ui/public/metric-label/component.tsx'
import { MetricMeta } from '@vednemesicnik/ui/public/metric-meta/component.tsx'
import { MetricValue } from '@vednemesicnik/ui/public/metric-value/component.tsx'
import { Metrics } from '@vednemesicnik/ui/public/metrics/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import type { Settings } from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import type { LayoutEditor } from '../../../ui/layout-editor.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { RuleBanners } from './rule-banners.tsx'
import { RuleFacts } from './rule-facts.tsx'
import { RuleHeader } from './rule-header.tsx'
import { RuleInvoices } from './rule-invoices.tsx'
import { RuleItems } from './rule-items.tsx'
import { ruleFigures } from './rule-page-words.ts'
import { type RuleQuestion, RuleQuestionDialog } from './rule-question-dialog.tsx'
import type { RuleRecord } from './rule-record.ts'
import { ruleState, ruleWaiting } from './rule-state.ts'

export type RulePageProps = {
  editor: LayoutEditor
  personNames: PersonNames
  /** The act asked about, in a dialog over the page. */
  question?: RuleQuestion
  record: RuleRecord
  settings: Settings
  /** Who signs for the association today, or null while nobody is appointed. */
  signerName: string | null
  today: Temporal.PlainDate
}

/** One standing order, read only: what it issues and when, and what has come of it so far (`4e`). */
export function RulePage(handle: Handle<RulePageProps>) {
  return () => {
    let {
      editor,
      personNames,
      question,
      record: { customer, invoices, plan },
      settings,
      signerName,
      today,
    } = handle.props
    let state = ruleState(plan, today)
    let waiting = ruleWaiting(plan, invoices, today)

    return (
      <Layout
        dialog={
          question === undefined ? undefined : (
            <RuleQuestionDialog
              plan={plan}
              question={question}
              state={state}
              today={today}
              waiting={waiting}
            />
          )
        }
        editor={editor}
        hasOwnHead
        section="customers"
        title={tied`Opakování: ${plan.name}`}
      >
        <ParentLink href={routes.customers.recurrence.index.href({ id: customer.id })}>
          {customer.name}
        </ParentLink>
        <RuleHeader
          customer={customer}
          invoices={invoices}
          personNames={personNames}
          plan={plan}
          state={state}
        />
        <RuleBanners
          customer={customer}
          isAdministrator={editor.isAdministrator}
          plan={plan}
          signerName={signerName}
          state={state}
          today={today}
          waiting={waiting}
        />
        <Metrics>
          {ruleFigures({ customer, invoices, plan, state, today }).map(({ label, meta, value }) => (
            <Metric key={label}>
              <MetricLabel>{label}</MetricLabel>
              <MetricValue>{value}</MetricValue>
              {meta === null ? null : <MetricMeta>{meta}</MetricMeta>}
            </Metric>
          ))}
        </Metrics>
        <RuleFacts
          customer={customer}
          personNames={personNames}
          plan={plan}
          settings={settings}
          state={state}
          today={today}
        />
        <RuleItems customer={customer} plan={plan} today={today} />
        <RuleInvoices invoices={invoices} plan={plan} state={state} today={today} />
      </Layout>
    )
  }
}
