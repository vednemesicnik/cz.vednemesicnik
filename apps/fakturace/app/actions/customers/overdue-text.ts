import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { OverdueDebt } from '../../domain/customer.ts'
import { daysBetween } from '../../domain/dates.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import { days, remindersSent } from '../../ui/public/plurals.ts'

/** What is past its day, never the whole debt. */
export function overdueTitle({ amount, days: longestDays, invoiceCount }: OverdueDebt): string {
  return invoiceCount === 1
    ? tied`Po splatnosti ${days(longestDays)} · ${formatAmountWithCurrency(amount)}`
    : tied`Celkem po splatnosti ${formatAmountWithCurrency(amount)} · nejdéle ${days(longestDays)}`
}

/**
 * The invoice a reminder is offered for, and how many it has had. It need not be the longest late
 * one: one that never arrived is passed over, and then the days of its own are said, since those
 * in the title are another's.
 */
export function remindedText(
  { days: longestDays, invoiceCount, toRemind }: OverdueDebt,
  today: Temporal.PlainDate,
): string {
  if (toRemind === null) return ''

  let number = toRemind.number ?? ''
  let lateDays = daysBetween(toRemind.dueDate, today)
  let offer =
    invoiceCount === 1
      ? `K faktuře ${number} můžete poslat upomínku.`
      : lateDays === longestDays
        ? `Upomínku můžete poslat k faktuře ${number}, která je po splatnosti nejdéle.`
        : `Upomínku můžete poslat k faktuře ${number}, která je ${days(lateDays)} po splatnosti.`
  return toRemind.reminders === 0
    ? tied`${offer} Zatím k ní neodešla žádná upomínka.`
    : tied`${offer} Už k ní ${remindersSent(toRemind.reminders)}.`
}
