import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Job } from './job.ts'
import type { JobState } from './job-run.ts'
import { exactPlanText, lastReportedAt } from './job-tag.ts'
import { rhythmText } from './schedule-text.ts'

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
  if (state.next !== null) {
    parts.push(`Další běh je naplánovaný na ${exactPlanText(state.next, today)}.`)
  }
  parts.push('Pokud se to opakuje, obraťte se na toho, kdo má úlohu na starosti.')
  return parts.join(' ')
}

/** The title of the Callout over the history while the job is _Neběží_ (`14e`): the step first. */
export const STOPPED_CALLOUT_TITLE = 'Dejte vědět tomu, kdo má úlohu na starosti.'

/**
 * The Callout's text under that title (`14e`, the copywriter's `8ltizgsg`, `8huj7wqi`). It says
 * only what the app knows: how often the job should run and when a run its schedule started last
 * reported, which a later run by hand does not change. Whether the job stopped
 * running or its reports stopped arriving, the app cannot tell, so neither is claimed. That
 * _Spustit teď_ runs the job once stands by the button, not here (`START_ONCE_TEXT`).
 */
export function stoppedCalloutText(
  job: Job,
  state: JobState,
  today: Temporal.Instant,
): string | null {
  if (state.kind !== 'stopped') return null
  let when = lastReportedAt(state.lastStartedAt, today)
  let rhythm = rhythmText(job.schedule)
  return tied`Úloha má běžet ${rhythm}. Z běhu podle plánu se naposledy ohlásila ${when}. Příčinu aplikace nezná.`
}
