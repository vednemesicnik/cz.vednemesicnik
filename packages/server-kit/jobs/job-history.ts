import { clockTime, formatDate } from '../prague-time.ts'
import type { Job } from './job.ts'
import { isOverdue, type JobRunRecord } from './job-run.ts'

/** Who started a run its schedule started (`14e`). */
export const TRIGGER_WHO = 'systém'

/** Who started the run, as the history names them: the person by hand, else the app itself. */
export function historyWho(run: JobRunRecord): string {
  return run.startedBy?.name ?? TRIGGER_WHO
}

/**
 * A run in the history, newest first (`14e`). One started by hand says so first, with the words
 * a scheduled run would get after it as they are: some have no verb or another subject, so one
 * full stop fits every job (`u2498dj6`).
 */
export function historyEvent(job: Job, run: JobRunRecord, now: Temporal.Instant): string {
  let event = scheduledEvent(job, run, now)
  return (run.startedBy ?? null) === null ? event : `Spuštěno ručně. ${event}`
}

function scheduledEvent(job: Job, run: JobRunRecord, now: Temporal.Instant): string {
  if (run.finishedAt === null) return isOverdue(run, now) ? 'Neohlásila výsledek' : 'Právě běží'
  let own = job.runEvent?.(run) ?? null
  if (own !== null) return own
  return run.outcome === 'failed' ? job.failedEvent : 'Skončila bez chyby'
}

/** `14. 11. 2026 9:00`: the history's own column, with the year and without _v_. */
export function historyTime(instant: Temporal.Instant): string {
  return `${formatDate(instant)} ${clockTime(instant)}`
}

/** The history of a job that never reported (`13c`, the same sentence over the queue). */
export function neverReportedText(job: Job): string {
  return `Úloha ${job.name} se zatím neohlásila.`
}
