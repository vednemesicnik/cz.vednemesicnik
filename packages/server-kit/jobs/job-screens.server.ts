/**
 * What the screens show of an app's jobs, read from the runs they recorded: the table (`14d`), a
 * job's page (`14e`), the sentence in Settings (`14a`) and the banner (`14i`). An app hands in its
 * own jobs and addresses.
 */

import type { JobCallout, JobHistoryItem } from '@vednemesicnik/ui/job-detail/component.tsx'
import type { JobRowView } from '@vednemesicnik/ui/jobs-table/component.tsx'
import { HISTORY_DAYS } from '@vednemesicnik/ui/public/job-labels.ts'

import {
  canStartFromList,
  canStartFromPage,
  isJobInBanner,
  isWorthShowing,
  type Job,
  stateOfJob,
} from './job.ts'
import { failedCalloutText, STOPPED_CALLOUT_TITLE, stoppedCalloutText } from './job-callout.ts'
import { historyEvent, historyTime, historyWho, neverReportedText } from './job-history.ts'
import { FAILURES_FOR_BANNER, type JobRunRecord, type JobState } from './job-run.ts'
import type { JobRunStore, JobSnapshot } from './job-runs.server.ts'
import { isExact } from './job-schedule.ts'
import { JOB_TONES, jobTag } from './job-tag.ts'
import { settingsSummary, type SummaryPart } from './jobs-summary.ts'
import { scheduleText } from './schedule-text.ts'

/** The job's latest runs and its tag, a start that waits for its run included. */
export async function readJobState(
  runs: JobRunStore,
  job: Job,
  today: Temporal.Instant,
): Promise<JobSnapshot & { state: JobState }> {
  let snapshot = await runs.snapshot(job.key, today)
  return { ...snapshot, state: stateOfJob(job, snapshot.latest, today, snapshot) }
}

/**
 * The _Kdy_ of a row: an app that runs the job itself knows it before the first run, a script's
 * rhythm only from a run that reported it.
 */
function rowSchedule(job: Job, intervalMinutes: number | undefined): string | null {
  if (intervalMinutes !== undefined) return scheduleText(intervalMinutes, job.schedule)
  if (job.schedule === undefined || !isExact(job.schedule)) return null
  return scheduleText(job.schedule.hour === undefined ? 60 : 24 * 60, job.schedule)
}

/**
 * The rows of the table, in the order of `jobs`.
 *
 * @param links.startHref Where _Spustit teď_ of that job posts, `null` for one it cannot start.
 */
export function readJobRows(
  runs: JobRunStore,
  jobs: readonly Job[],
  today: Temporal.Instant,
  links: { showHref(job: string): string; startHref(job: string): string | null },
): Promise<JobRowView[]> {
  return Promise.all(
    jobs.map(async (job) => {
      let { latest, scheduled, state } = await readJobState(runs, job, today)
      return {
        name: job.name,
        schedule: rowSchedule(job, (scheduled ?? latest)?.intervalMinutes),
        showHref: isWorthShowing(state) ? links.showHref(job.key) : null,
        startAction: canStartFromList(state) ? links.startHref(job.key) : null,
        summary: job.summary,
        tag: { ...jobTag(state, today, job, latest), tone: JOB_TONES[state.kind] },
      }
    }),
  )
}

/** The Callout over the history: how often a quiet job should run, or what a failed run left. */
function calloutOf(
  job: Job,
  { latest, scheduled, state }: JobSnapshot & { state: JobState },
  today: Temporal.Instant,
  canStart: boolean,
): JobCallout | null {
  let stopped =
    scheduled === null ? null : stoppedCalloutText(state, scheduled.intervalMinutes, today, job)
  if (stopped !== null) {
    return { error: null, text: stopped, title: STOPPED_CALLOUT_TITLE, tone: 'error' }
  }
  let failed = failedCalloutText(job, state, today)
  if (failed === null) return null
  if (latest === null || job.failedCalloutOf === undefined) {
    return { error: latest?.error ?? null, text: failed, title: null, tone: 'error' }
  }
  let own = job.failedCalloutOf(latest, failed, canStart)
  return own === null ? null : { error: latest.error, ...own, tone: 'error' }
}

/** A job's page as `JobDetail` draws it, with the run and the state it was read from. */
export type JobDetailView = {
  callout: JobCallout | null
  history: readonly JobHistoryItem[]
  latest: JobRunRecord | null
  name: string
  neverText: string
  start: { action: string; isOnce: boolean } | null
  state: JobState
}

/** @param startHref Where _Spustit teď_ posts, `null` for a job the app cannot start. */
export async function readJobDetail(
  runs: JobRunStore,
  job: Job,
  today: Temporal.Instant,
  startHref: string | null,
): Promise<JobDetailView> {
  let since = today.subtract({ hours: 24 * HISTORY_DAYS })
  let [read, recent] = await Promise.all([
    readJobState(runs, job, today),
    runs.history(job.key, since),
  ])
  let { latest, state } = read
  /* A job silent for longer than the history reaches still shows when it last reported, which is
     what _Neběží_ sends people here to find (`14d`). */
  let shown = recent.length === 0 && latest !== null ? [latest] : recent
  return {
    callout: calloutOf(job, read, today, startHref !== null),
    history: shown.map((run) => ({
      event: historyEvent(job, run, today),
      time: historyTime(run.startedAt),
      who: historyWho(run),
    })),
    latest,
    name: job.name,
    neverText: neverReportedText(job),
    start:
      startHref !== null && canStartFromPage(state)
        ? { action: startHref, isOnce: state.kind === 'stopped' }
        : null,
    state,
  }
}

/** The sentence under _Úlohy na pozadí_ in Settings. */
export async function readJobsSummary(
  runs: JobRunStore,
  jobs: readonly Job[],
  today: Temporal.Instant,
): Promise<readonly SummaryPart[]> {
  let rows = await Promise.all(
    jobs.map(async (job) => {
      let { latest, state } = await readJobState(runs, job, today)
      return { job, latest, state }
    }),
  )
  return settingsSummary(rows, today)
}

/**
 * One run more than the rule needs, so a run in progress can be skipped. Only a job whose interval
 * is shorter than `RUN_LIMIT_MINUTES` could have two open at once; the banner then waits for them.
 */
const RUNS_READ = FAILURES_FOR_BANNER + 1

/** The jobs that stand in the banner, each once and in the order of `jobs`. */
export async function readFailingJobs(
  runs: JobRunStore,
  jobs: readonly Job[],
  at: Temporal.Instant,
): Promise<readonly Job[]> {
  let read = await Promise.all(
    jobs.map(async (job) => ({
      job,
      latest: await runs.latestRuns(job.key, RUNS_READ),
      scheduled: await runs.latestScheduled(job.key),
    })),
  )
  return read
    .filter(({ job, latest, scheduled }) => isJobInBanner(job, latest, at, scheduled))
    .map(({ job }) => job)
}
