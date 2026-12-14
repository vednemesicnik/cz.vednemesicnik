import type { JobRunRecord } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { emailsGenitive, emailsText } from '../domain/public/counts.ts'
import { longDay, pragueDate } from '../domain/time.ts'

/**
 * What a run of _Připomínky_ leaves in `job_runs.summary`, and what _Úlohy na pozadí_ says of it
 * (`as9vcwp5`).
 */

export type ReminderRun = {
  /** Meetings whose e-mails were not even handed over: an error, or the organiser's daily cap. */
  skippedMeetings: number
  /** E-mails nobody confirmed, those of an earlier run still without an answer among them. */
  unconfirmed: number
}

export function writeReminderRun(run: ReminderRun): string {
  return JSON.stringify(run)
}

/** The run as it was recorded; `null` for one that threw before it could say. */
export function readReminderRun(summary: string | null): ReminderRun | null {
  if (summary === null) return null
  return JSON.parse(summary) as ReminderRun
}

/** `U 2 e-mailů se nepodařilo potvrdit odeslání`, when that is all that went wrong. */
export function reminderRunEvent(run: JobRunRecord): string | null {
  let reminders = readReminderRun(run.summary)
  if (reminders === null || reminders.unconfirmed === 0 || reminders.skippedMeetings > 0) {
    return null
  }
  return tied`U ${emailsGenitive(reminders.unconfirmed)} se nepodařilo potvrdit odeslání`
}

/**
 * The same over the history, with the day a run by hand still helps: a vote that ends is reminded
 * only the day before. `null` for a run that says no more than that it failed.
 */
export function reminderRunCallout(run: JobRunRecord): string | null {
  let event = reminderRunEvent(run)
  if (event === null) return null
  let day = longDay(pragueDate(run.startedAt))
  return tied`${event}. Pokud je ještě ${day}, zvolte Spustit teď.`
}

/** `2 e-maily bez potvrzení`, after the last run in the list of jobs (`16d`). */
export function reminderFailureNote(run: JobRunRecord): string | null {
  let unconfirmed = readReminderRun(run.summary)?.unconfirmed ?? 0
  return unconfirmed === 0 ? null : tied`${emailsText(unconfirmed)} bez potvrzení`
}
