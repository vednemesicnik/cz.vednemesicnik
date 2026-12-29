import type { JobRunRecord } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * What a run of _Opakované faktury_ leaves in `job_runs.summary`, and what _Úlohy na pozadí_ says
 * of it (`i2ktq3uw`).
 */

export type StandingOrdersRun = {
  /** The numbers of the invoices still without a document. */
  unfiled: string[]
}

export function writeStandingOrdersRun(run: StandingOrdersRun): string {
  return JSON.stringify(run)
}

/** The numbers a run left without a document; none for one that threw before it could say. */
function unfiledOf({ summary }: JobRunRecord): string[] {
  return summary === null ? [] : (JSON.parse(summary) as StandingOrdersRun).unfiled
}

/** `U faktur 20260014, 20260015 se nepodařilo uložit PDF`, in the history. */
export function standingOrdersEvent(run: JobRunRecord): string | null {
  let unfiled = unfiledOf(run)
  if (unfiled.length === 0) return null
  return tied`U ${unfiled.length === 1 ? 'faktury' : 'faktur'} ${unfiled.join(', ')} se nepodařilo uložit PDF`
}

/** The same over the history, with what the next run does about it. */
export function standingOrdersCallout(run: JobRunRecord): string | null {
  let event = standingOrdersEvent(run)
  return event === null ? null : tied`${event}. Úloha to automaticky zkusí znovu.`
}

/** `2 faktury bez PDF`, after the last run in the list of jobs. */
export function standingOrdersNote(run: JobRunRecord): string | null {
  let { length } = unfiledOf(run)
  if (length === 0) return null
  if (length === 1) return tied`1 faktura bez PDF`
  return length < 5 ? tied`${length} faktury bez PDF` : tied`${length} faktur bez PDF`
}
