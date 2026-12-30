import type { RecurrencePlan, RecurrencePeriod } from '../domain/recurrence.ts'
import { nextIssueOn } from '../domain/recurrence.ts'

/* What several screens say of standing orders, and which of the orders they speak about. */

const PERIOD_LABELS: Record<RecurrencePeriod, string> = {
  'half-yearly': 'pololetně',
  monthly: 'měsíčně',
  quarterly: 'čtvrtletně',
  yearly: 'ročně',
}

export function periodLabel(period: RecurrencePeriod): string {
  return PERIOD_LABELS[period]
}

/** Czech counts rules three ways, like everything else in this app. */
export function rules(count: number): string {
  if (count === 1) return '1 pravidlo'
  if (count < 5) return `${count} pravidla`
  return `${count} pravidel`
}

/**
 * The rules that are actually going to write something.
 *
 * Three ways a rule can be on the customer and still write nothing: somebody paused it,
 * somebody ended it, or it ran out of dates. All three matter to anything that warns about
 * what an edit will reach — a promise about "the nearest issue" of a plan that has no
 * nearest issue is a promise about nothing.
 */
export function firingPlans(
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): RecurrencePlan[] {
  return plans.filter(
    (plan) => plan.paused === null && plan.ended === null && nextIssueOn(plan, today) !== null,
  )
}

/** The plans that would write something once somebody switches them on: neither ended nor run out. */
export function resumablePlans(
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): RecurrencePlan[] {
  return plans.filter((plan) => plan.ended === null && nextIssueOn(plan, today) !== null)
}

/** The plan that writes something first and the day it does, ignoring those that will not. */
export function soonestIssue(
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): { on: Temporal.PlainDate; plan: RecurrencePlan } | null {
  let issues = firingPlans(plans, today).flatMap((plan) => {
    let on = nextIssueOn(plan, today)
    return on === null ? [] : [{ on, plan }]
  })
  return issues.toSorted((left, right) => Temporal.PlainDate.compare(left.on, right.on))[0] ?? null
}
