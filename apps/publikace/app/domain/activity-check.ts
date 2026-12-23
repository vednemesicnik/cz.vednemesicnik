/**
 * The daily job that asks the newsroom twice a year who goes on (#1591): its time, what it keeps of
 * a run and the words of both on _Úlohy na pozadí_ (`14d`, `14e`, `14i`).
 */

import type { ExactTimes } from '@vednemesicnik/server-kit/jobs/job-schedule.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ActivityStep } from './activity-ladder.ts'

export const ACTIVITY_CHECK_JOB = 'activity-check'
export const ACTIVITY_CHECK_JOB_NAME = tied`Dotaz na pokračování`
export const ACTIVITY_CHECK_SUMMARY = tied`zeptá se, kdo pokračuje, připomene a vyřadí`

/**
 * Every morning at 9:00 in Prague. A missed run is made up for until 21:00, so nobody hears from
 * the job at night; the next morning's does the work of one missed altogether.
 */
export const ACTIVITY_CHECK_TIMES: ExactTimes = {
  hour: 9,
  madeUpWithin: Temporal.Duration.from({ hours: 12 }),
  minute: 0,
}

/** What a run did, as it is kept with it (`job_runs.summary`). */
export type ActivityRun = {
  /** People marked as outside the newsroom. */
  drops: number
  /** People whose e-mail was confirmed at one address at least, by what it was. */
  questions: number
  reminders: number
  warnings: number
  /** E-mails the mail service takes for no address at all. */
  refused: number
  /** E-mails it did not confirm for any other reason; the next run sends them again. */
  unconfirmed: number
}

/** Which count of the run a confirmed e-mail belongs to; the notice of a drop is in `drops`. */
export const COUNTED_AS: Record<ActivityStep, 'questions' | 'reminders' | 'warnings' | null> = {
  drop: null,
  'final-warning': 'warnings',
  'first-reminder': 'reminders',
  question: 'questions',
  'second-reminder': 'reminders',
}

export function writeActivityRun(run: ActivityRun): string {
  return JSON.stringify(run)
}

export function readActivityRun(text: string | null): ActivityRun | null {
  if (text === null) return null
  try {
    let value: unknown = JSON.parse(text)
    if (typeof value !== 'object' || value === null) return null
    let kept = value as Record<string, unknown>
    let count = (key: keyof ActivityRun) => (typeof kept[key] === 'number' ? kept[key] : 0)
    return {
      drops: count('drops'),
      questions: count('questions'),
      refused: count('refused'),
      reminders: count('reminders'),
      unconfirmed: count('unconfirmed'),
      warnings: count('warnings'),
    }
  } catch {
    return null
  }
}

/**
 * A run in the history (`14e`). The counts have fixed labels, each only when it is not zero, so
 * no word has to change its form with the number.
 */
export function activityRunEvent(run: ActivityRun): string {
  let counts = [
    { count: run.questions, label: 'dotazy' },
    { count: run.reminders, label: 'připomínky' },
    { count: run.warnings, label: tied`poslední upozornění` },
    { count: run.drops, label: tied`vyřazení lidé` },
    { count: run.unconfirmed, label: tied`nepotvrzené e-\u2060maily` },
    { count: run.refused, label: tied`neplatné adresy` },
  ].filter(({ count }) => count > 0)
  if (counts.length === 0) return tied`Nikomu nebylo co poslat.`
  let line = counts.map(({ count, label }) => `${label}: ${count}`).join(' · ')
  return `${line.charAt(0).toUpperCase()}${line.slice(1)}.`
}

/** What the tag's line adds after the last run when it failed (`14d`). */
export const ACTIVITY_CHECK_FAILURE_NOTE = tied`odeslání nepotvrzeno`

export const ACTIVITY_CHECK_FAILED_EVENT = tied`Skončila s chybou`
export const ACTIVITY_CHECK_FAILED_CALLOUT = tied`Úloha skončila s chybou. Některé e-\u2060maily už mohly odejít.`
export const ACTIVITY_CHECK_BANNER = tied`Dotazy na pokračování teď nemusí odcházet.`
