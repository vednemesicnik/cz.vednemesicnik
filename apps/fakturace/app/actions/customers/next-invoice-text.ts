import { formatDate } from '../../domain/dates.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { soonestIssue } from '../../ui/recurrence-labels.ts'

/**
 * _další faktura se vystaví 1. 2. 2027_, _první koncept vznikne 1. 2. 2027_, or null when none of the
 * standing orders will write anything. It is the first while they have had no date yet.
 */
export function nextInvoiceText(
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): string | null {
  let soonest = soonestIssue(plans, today)
  if (soonest === null) return null

  let which = plans.every((plan) => plan.issued === 0) ? 'první' : 'další'
  let on = formatDate(soonest.on)
  return soonest.plan.outcome === 'draft'
    ? `${which} koncept vznikne ${on}`
    : `${which} faktura se vystaví ${on}`
}
