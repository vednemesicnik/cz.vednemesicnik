import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { OverdueDebt } from '../../domain/customer.ts'
import { daysBetween } from '../../domain/dates.ts'
import { days, remindersSent } from '../../ui/public/plurals.ts'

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
  let sent = toRemind.reminders
  if (invoiceCount === 1) {
    return sent === 0
      ? tied`Faktura ${number} zatím bez upomínky.`
      : tied`K faktuře ${number} ${remindersSent(sent)}.`
  }

  let which =
    lateDays === longestDays
      ? `Nejdéle po splatnosti je faktura ${number}.`
      : `Faktura ${number} je ${days(lateDays)} po splatnosti.`
  return sent === 0
    ? tied`${which} Zatím bez upomínky.`
    : tied`${which} ${capitalized(remindersSent(sent, 'k ní'))}.`
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
