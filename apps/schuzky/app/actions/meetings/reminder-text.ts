import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  NOTICES_PER_DAY,
  REMINDER_INTERVAL,
  type ReminderState,
} from '../../data/meetings.server.ts'
import { emailsText, peopleDative } from '../../domain/public/counts.ts'
import { atTime, calendarDate, onDay, pragueDate } from '../../domain/time.ts'

/* _Připomenout_'s words (`14j`; copy `xyxwdvnn`, `ez4oqe85`). */

/** `1 připomínky`, `2 připomínek`: a count of reminders after _u_. */
function remindersGenitive(count: number): string {
  return `${count} ${count === 1 ? 'připomínky' : 'připomínek'}`
}

/** `Připomínka hlasování odešla 4 lidem.`: the reminders that left. */
export function remindedMessage(sent: number): string {
  return `Připomínka hlasování odešla ${peopleDative(sent)}.`
}

/**
 * What nothing confirmed first, then what left, as after a meeting's invitations. An unconfirmed
 * e-mail may have left, so no sentence says it did not.
 */
export function partlyRemindedMessage(sent: number, failed: number): string {
  if (sent > 0) {
    return tied`U ${remindersGenitive(failed)} se nepodařilo potvrdit odeslání. ${remindedMessage(sent)}`
  }
  return failed === 1
    ? tied`Zkuste připomenout později. Odeslání připomínky se nepodařilo potvrdit.`
    : tied`Zkuste připomenout později. Odeslání žádné z připomínek se nepodařilo potvrdit.`
}

export const REMIND_MESSAGES = {
  nobody: tied`Už není komu poslat připomínku.`,
  notVoting: tied`Hlasování skončilo. Připomínka nikomu neodešla.`,
}

/**
 * When the last reminder went and when the next may: the next only while voting still runs then.
 * After a refused send it says the reminder went already (`isAlready`).
 */
export function remindedAtSentence(
  lastAt: Temporal.Instant,
  deadline: Temporal.PlainDate,
  isAlready = false,
): string {
  let went = tied`Připomínka ${isAlready ? 'už ' : ''}odešla ${calendarDate(lastAt)} ${atTime(lastAt)}.`
  let nextAt = lastAt.add(REMINDER_INTERVAL)
  let next =
    Temporal.PlainDate.compare(pragueDate(nextAt), deadline) <= 0
      ? tied`Další můžete poslat ${onDay(pragueDate(nextAt))} ${atTime(nextAt)}.`
      : tied`Do konce hlasování už další poslat nemůžete.`
  return `${went} ${next}`
}

/** Why the day's cap leaves no room for a reminder to all `recipients`. */
export function reminderCapSentence(
  recipients: number,
  remaining: number,
  deadline: Temporal.PlainDate,
  today: Temporal.PlainDate,
): string {
  if (remaining > 0) {
    return tied`Dnes můžete poslat ještě ${emailsText(remaining)}. Připomínka by se posílala ${peopleDative(recipients)}.`
  }
  let first = today.equals(deadline)
    ? tied`Do konce hlasování už připomínku poslat nemůžete.`
    : tied`Zkuste připomenout zítra.`
  return `${first} ${tied`Dnes už za vás aplikace odeslala ${NOTICES_PER_DAY} e-mailů.`}`
}

/**
 * What stands in place of _Připomenout_ under _Bez hlasu_ while it cannot go (`14j`), or `null`
 * when the button stands.
 */
export function reminderBlock(
  state: ReminderState,
  recipients: number,
  deadline: Temporal.PlainDate,
  at: Temporal.Instant,
): string | null {
  if (
    state.lastAt !== null &&
    Temporal.Instant.compare(at, state.lastAt.add(REMINDER_INTERVAL)) < 0
  ) {
    return remindedAtSentence(state.lastAt, deadline)
  }
  if (recipients > state.remaining) {
    return reminderCapSentence(recipients, state.remaining, deadline, pragueDate(at))
  }
  return null
}
