import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Customer } from '../../domain/customer.ts'
import { formatDate } from '../../domain/dates.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { firingPlans, soonestIssue } from '../../ui/recurrence-labels.ts'

/** What a change of a customer means for their standing orders. */
export type RecurrenceImpact = { text: string; title: string }

const KEPT = tied`Každé pravidlo má vlastní ceny, položky a číslo objednávky. Už založené koncepty ani vystavené faktury se nezmění.`

/**
 * The sentence over the form's submit, or null when no standing order will read the record: an
 * ended one is over for good, and a paused one is worth a word only in the archive, where they all
 * are (`1m`).
 */
export function recurrenceImpact(
  customer: Customer,
  plans: readonly RecurrencePlan[],
  today: Temporal.PlainDate,
): RecurrenceImpact | null {
  let read = plans.filter((plan) => plan.ended === null)
  if (customer.archived) {
    if (read.length === 0) return null
    return {
      text:
        read.length === 1
          ? tied`Pravidlo je pozastavené. Údaje převezme až při prvním vystavení po zapnutí. ${KEPT}`
          : tied`Pozastavená pravidla převezmou údaje až při prvním vystavení po zapnutí každého z nich. ${KEPT}`,
      title: titleFor(read.length),
    }
  }

  let firing = firingPlans(plans, today)
  let soonest = soonestIssue(firing, today)
  if (soonest === null) return null

  return {
    text: tied`Nejbližší vystavení ${formatDate(soonest)}. ${KEPT}`,
    title: titleFor(firing.length),
  }
}

function titleFor(planCount: number): string {
  return planCount === 1
    ? tied`Pravidlo opakování při každém vystavení převezme aktuální adresu, splatnost, e-mail a zaokrouhlení.`
    : tied`Pravidla opakování při každém vystavení převezmou aktuální adresu, splatnost, e-mail a zaokrouhlení.`
}
