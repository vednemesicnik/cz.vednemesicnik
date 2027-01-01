import { type Invoice, invoiceState } from '../../../domain/invoice.ts'
import { nextIssueOn, type RecurrencePlan, SCHEDULER } from '../../../domain/recurrence.ts'
import { type LeftDraft, leftDrafts } from '../../../domain/scheduled-act.ts'

/**
 * Where a standing order stands. An exhausted one has had its last date, by the count or by the day
 * it ends on, and it says so even when somebody paused it, since switching it on would issue nothing.
 */
export type RuleState = 'ended' | 'exhausted' | 'paused' | 'running'

export function ruleState(plan: RecurrencePlan, today: Temporal.PlainDate): RuleState {
  if (plan.ended !== null) return 'ended'
  if (nextIssueOn(plan, today) === null) return 'exhausted'
  return plan.paused === null ? 'running' : 'paused'
}

/** What a standing order left for a person, the oldest first. */
export type RuleWaiting = {
  drafts: LeftDraft[]
  /** Issued, and not sent yet. */
  unsent: Invoice[]
}

function byDay(left: Invoice, right: Invoice): number {
  return Temporal.PlainDate.compare(left.issueDate, right.issueDate)
}

export function ruleWaiting(
  plan: RecurrencePlan,
  invoices: readonly Invoice[],
  today: Temporal.PlainDate,
): RuleWaiting {
  return {
    drafts: leftDrafts(plan, invoices).sort((left, right) => byDay(left.invoice, right.invoice)),
    unsent: issuedByRule(plan, invoices)
      .filter((invoice) => invoiceState(invoice, today) === 'issued')
      .sort(byDay),
  }
}

/** Whether the scheduler issued it, and not a person from a draft the rule had left. */
export function isIssuedBySchedule(invoice: Invoice): boolean {
  return invoice.history.some(({ by, kind }) => kind === 'issued' && by.name === SCHEDULER.name)
}

/** The invoices a standing order issued, without the drafts it left, in the order of `invoices`. */
export function issuedByRule(plan: RecurrencePlan, invoices: readonly Invoice[]): Invoice[] {
  return invoices.filter(
    (invoice) => invoice.recurrenceId === plan.id && invoice.status !== 'draft',
  )
}
