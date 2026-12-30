import { formatDate } from '../../domain/dates.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { soonestIssue } from '../../ui/recurrence-labels.ts'

/**
 * _další faktura se vystaví 1. 2. 2027_, or null when none of the standing orders will issue one. It
 * is the first while they have issued none.
 */
export function nextInvoiceText(
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): string | null {
  let soonest = soonestIssue(plans, today)
  if (soonest === null) return null

  let which = plans.every((plan) => plan.issued === 0) ? 'první' : 'další'
  return `${which} faktura se vystaví ${formatDate(soonest)}`
}
