import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { type Customer, isReadyToInvoice } from '../../domain/customer.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { firingPlans, resumablePlans } from '../../ui/recurrence-labels.ts'
import { capitalized } from './capitalized.ts'
import { nextInvoiceText } from './next-invoice-text.ts'

/** What a change of a customer means for their standing orders. */
export type RecurrenceImpact = { text: string; title: string }

const READ = 'aktuální adresu, splatnost, e-mail a zaokrouhlení z této karty'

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
  if (customer.archived) {
    let count = resumablePlans(plans, today).length
    if (count === 0) return null
    return {
      text: kept(customer, count),
      title:
        count === 1
          ? tied`Pravidlo opakování je pozastavené. Až ho znovu zapnete, použije při prvním vystavení faktury ${READ}.`
          : tied`Pravidla opakování jsou pozastavená. Až některé z nich znovu zapnete, použije při prvním vystavení faktury ${READ}.`,
    }
  }

  let firing = firingPlans(plans, today)
  let next = nextInvoiceText(plans, today)
  if (next === null) return null

  return {
    text: tied`${capitalized(next)}. ${kept(customer, firing.length)}`,
    title:
      firing.length === 1
        ? tied`Při každém vystavení faktury použije pravidlo opakování ${READ}.`
        : tied`Při každém vystavení faktury použijí pravidla opakování ${READ}.`,
  }
}

/** While the address is not whole, the drafts that lack it take the change over, so nothing says they stay. */
function kept(customer: Customer, planCount: number): string {
  let which = planCount === 1 ? 'Pravidlo' : 'Každé pravidlo'
  let own = tied`${which} má vlastní ceny, položky a číslo objednávky.`
  return isReadyToInvoice(customer)
    ? tied`${own} Stávající koncepty ani vystavené faktury se nezmění.`
    : own
}
