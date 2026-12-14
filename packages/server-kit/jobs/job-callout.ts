import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { clockTime } from '../prague-time.ts'
import type { Job } from './job.ts'
import type { JobState } from './job-run.ts'
import { isExact, isHourly } from './job-schedule.ts'
import { exactPlanText, hourWindowText, lastReportedAt } from './job-tag.ts'
import { rhythmText } from './schedule-text.ts'

/** A job that runs in windows promises the window, not a minute (`0a92jylv`). */
function nextRunSentence(
  { schedule }: Job,
  next: Temporal.Instant,
  today: Temporal.Instant,
): string {
  if (schedule !== undefined && isHourly(schedule)) {
    return `Další běh se očekává ${hourWindowText(next)}.`
  }
  if (schedule !== undefined && isExact(schedule)) {
    return `Další běh je naplánovaný na ${exactPlanText(next, today)}.`
  }
  return `Další běh proběhne kolem ${clockTime(next)}.`
}

/**
 * The Callout over the history while the job is _S chybou_ (`14e`). It says what holds, because
 * nothing in the app mends a job: what the failure left, the next run while there is one to
 * expect, and who to turn to when it keeps failing.
 */
export function failedCalloutText(
  job: Job,
  state: JobState,
  today: Temporal.Instant,
): string | null {
  if (state.kind !== 'failed') return null
  let parts = [
    state.isUnreported ? 'Úloha neohlásila, jak poslední běh skončil.' : job.failedCallout,
  ]
  if (state.next !== null) parts.push(nextRunSentence(job, state.next, today))
  parts.push('Pokud se to opakuje, obraťte se na toho, kdo má úlohu na starosti.')
  return parts.join(' ')
}

/** The title of the Callout over the history while the job is _Neběží_ (`14e`): the step first. */
export const STOPPED_CALLOUT_TITLE = 'Dejte vědět tomu, kdo má úlohu na starosti.'

/**
 * The Callout's text under that title (`14e`, the copywriter's `8ltizgsg`, `8huj7wqi`). It says
 * only what the app knows: how often the job should run and when a run its trigger started last
 * reported, which a later run by hand does not change. Whether the job stopped
 * running or its reports stopped arriving, the app cannot tell, so neither is claimed. That
 * _Spustit teď_ runs the job once stands by the button, not here (`START_ONCE_TEXT`).
 */
export function stoppedCalloutText(
  state: JobState,
  intervalMinutes: number,
  today: Temporal.Instant,
  job?: Job,
): string | null {
  if (state.kind !== 'stopped') return null
  if (job?.stoppedText !== undefined) return job.stoppedText
  let when = lastReportedAt(state.lastStartedAt, today)
  let rhythm = rhythmText(intervalMinutes, job?.schedule)
  return tied`Úloha má běžet ${rhythm}. Z běhu podle plánu se naposledy ohlásila ${when}. Příčinu aplikace nezná.`
}
