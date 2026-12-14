/**
 * A background job as an app describes it, and what follows from its state (`14d`, `14e` and `14i`
 * on Publikace's canvas, which every Remix app's jobs page shares). Each app lists its own jobs.
 * The wording outside the drawing went through the copywriter (`zwo233qd`).
 */

import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  isInJobsBanner,
  type JobRun,
  type JobRunRecord,
  type JobState,
  type JobStateFacts,
  jobState,
} from './job-run.ts'
import type { JobSchedule } from './job-schedule.ts'

export type Job = {
  /** What a reported failure left behind, in the history and over it: the job's own words. */
  failedCallout: string
  failedEvent: string
  /**
   * The sentence over the screens of those who look after the jobs once the job failed twice in a row or stopped reporting
   * (`14i`): its name as the subject and one consequence the editors can check, the shape every
   * job's takes (`acs9lly8`). It names the consequence, not the cause, so it holds for both.
   */
  failingBanner: string
  /** As `job_runs` names it, and as its address does. */
  key: string
  name: string
  /** The line under the name: what the job does. */
  summary: string
  /**
   * When the job runs: the hour or hours Google picks the minute of, or the times the app itself
   * keeps. It decides when the job is _Neběží_ (`14d`); without it, the reported interval does.
   */
  schedule?: JobSchedule
  /** The job's own words for a run that ended, from what it reported (`14e`). */
  runEvent?(run: JobRunRecord): string | null
  /** What a failed run adds to the tag's line, after the last run (`14d`). */
  failureNote?(run: JobRunRecord): string | null
  /** Whether this one run already puts the job in the banner (`14i`); else two failures do. */
  isAlarm?(run: JobRunRecord): boolean
  /**
   * The Callout over the history after a failed run, when the job says more (`14e`); `generic` is
   * the one every job gets, for a job that only adds to it, and `canStart` whether the page offers
   * _Spustit teď_. `null` shows none.
   */
  failedCalloutOf?(run: JobRunRecord, generic: string, canStart: boolean): FailedCallout | null
  /** The Callout's text while the job is _Neběží_, for a job with a window (`14e`). */
  stoppedText?: string
}

/** What a job's own Callout says after a failed run, and whom it was about (`14e`). */
export type FailedCallout = {
  groups?: readonly { items: readonly string[]; lead: string }[]
  text: string
  title: string | null
}

/**
 * The tag of the job's latest run, by its own rules: its schedule, and what its runs report. `facts`
 * carry the latest scheduled run and a start by hand that waits for its run (`JobStateFacts`).
 */
export function stateOfJob(
  job: Job,
  latest: JobRunRecord | null,
  now: Temporal.Instant,
  facts: JobStateFacts = {},
): JobState {
  return jobState(latest, now, job.schedule, facts)
}

/** Whether the job stands in the banner over every editor screen (`14i`), by its own rules. */
export function isJobInBanner(
  job: Job,
  runs: readonly JobRunRecord[],
  now: Temporal.Instant,
  scheduled?: JobRun | null,
): boolean {
  return isInJobsBanner(runs, now, {
    isAlarm: job.isAlarm,
    scheduled,
    schedule: job.schedule,
  })
}

/**
 * _Zobrazit_ only where somebody first needs to know why: _S chybou_ and _Neběží_ (`14d`). Of the
 * other tags, _V pořádku_ and _Zatím se neohlásila_ carry _Spustit teď_ (`canStartFromList`).
 */
export function isWorthShowing(state: JobState): boolean {
  return state.kind === 'failed' || state.kind === 'stopped'
}

/**
 * _Spustit teď_ in the list: only on a job that does not run and that nobody first needs to look
 * at (`14d`). _Neběží_ has it on its own page, by the sentence that it runs the job once (`14e`).
 */
export function canStartFromList(state: JobState): boolean {
  return state.kind === 'ok' || state.kind === 'never'
}

/** _Spustit teď_ on the job's page: in every state but _Běží_ (`14e`). */
export function canStartFromPage(state: JobState): boolean {
  return state.kind !== 'running'
}

/** The banner when more than one job keeps failing: their sentences would not fit one Callout. */
export const MANY_FAILING_JOBS_BANNER = tied`U několika úloh na pozadí chybí potvrzení, že proběhly v pořádku.`

/** The sentence of the banner over every editor screen for these jobs (`14i`). */
export function failingJobsBanner(jobs: readonly Job[]): string {
  let [only, ...others] = jobs
  return only !== undefined && others.length === 0 ? only.failingBanner : MANY_FAILING_JOBS_BANNER
}
