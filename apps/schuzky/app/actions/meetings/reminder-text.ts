import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  NOTICES_PER_DAY,
  REMINDER_INTERVAL,
  type ReminderState,
} from '../../data/meetings.server.ts'
import { atTime, calendarDate, onDay, pragueDate } from '../../domain/time.ts'

/* _Připomenout_'s words (`14j`; copy `xyxwdvnn`). */

/** `1 připomínku`, `3 připomínky`, `5 připomínek`: a count of reminders as an object. */
function remindersCount(count: number): string {
  if (count === 1) return '1 připomínku'
  return `${count} ${count >= 2 && count <= 4 ? 'připomínky' : 'připomínek'}`
}

/** `1 e-mail`, `2 e-maily`, `5 e-mailů`. */
function emailsCount(count: number): string {
  if (count === 1) return '1 e-mail'
  return `${count} ${count >= 2 && count <= 4 ? 'e-maily' : 'e-mailů'}`
}

/** `jednomu člověku`, `4 lidem`. */
function peopleDative(count: number): string {
  return count === 1 ? 'jednomu člověku' : `${count} lidem`
}

/** `Připomínka hlasování odešla 4 lidem.`: the reminders that left. */
export function remindedMessage(sent: number): string {
  return `Připomínka hlasování odešla ${peopleDative(sent)}.`
}

/** What failed first, then what left, as after a meeting's invitations; or that nothing left. */
export function partlyRemindedMessage(sent: number, failed: number): string {
  if (sent === 0) return tied`Zkuste připomenout později. Žádnou připomínku se nepodařilo odeslat.`
  return `${remindersCount(failed)} se nepodařilo odeslat. ${remindedMessage(sent)}`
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
    return tied`Dnes můžete poslat ještě ${emailsCount(remaining)}. Připomínka by se posílala ${peopleDative(recipients)}.`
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
