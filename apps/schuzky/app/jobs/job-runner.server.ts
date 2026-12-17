import { RUN_LIMIT_MINUTES, type StartedBy } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { latestTime } from '@vednemesicnik/server-kit/jobs/job-schedule.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { HISTORY_DAYS } from '@vednemesicnik/ui/public/job-labels.ts'

import type { JobRunStore } from '../data/job-runs.server.ts'
import type { JobReport, JobWork } from './job-work.server.ts'
import type { JobKey, ScheduledJob } from './jobs.ts'

/**
 * Runs the jobs in the app's process and records every run (`architecture.md` § Background jobs).
 * A job never runs twice at once, whoever starts it, and the jobs do not wait for one another.
 */
export type JobRunner = {
  /**
   * Starts every job whose time has come since its last scheduled run and answers once they are
   * started, not done. A time missed while the process was down is made up for here, once however
   * many were missed; a job that never ran waits for its first time after the process started. A
   * scheduled run the process died in is started again after the job's `resumesAfter`.
   */
  runDue(): Promise<void>
  /** _Spustit teď_: starts the job once and records who asked. Nothing when it already runs. */
  runNow(job: JobKey, by: StartedBy): Promise<void>
  /**
   * Runs the job once as its schedule would and waits for its end. `workAt` is the moment the job
   * works as if it were, the present without it; the run is recorded at the present either way.
   */
  runScheduled(job: JobKey, workAt?: Temporal.Instant): Promise<void>
  /** Starts nothing more and waits for what runs, so the database can close after it. */
  stop(): Promise<void>
}

/** `startKey` names the start by hand the run answers, `workAt` the moment the job works at. */
type RunStart = { startKey?: string; workAt?: Temporal.Instant }

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function createJobRunner({
  jobs,
  now,
  reportError,
  runs,
  work,
}: {
  jobs: readonly ScheduledJob[]
  now: () => Temporal.Instant
  reportError: ReportError
  runs: JobRunStore
  work: JobWork
}): JobRunner {
  let createdAt = now()
  let running = new Map<JobKey, Promise<void>>()
  let isStopped = false

  function reportFailure(message: string, error: unknown): void {
    console.error(`[jobs] ${message}`, error)
    reportError(error, 'jobs')
  }

  /** What the job says of its run, or what it threw. */
  async function attempt(job: JobKey, at: Temporal.Instant): Promise<JobReport> {
    try {
      return (await work[job](at)) ?? { error: null, summary: null }
    } catch (error) {
      reportFailure(`${job} failed`, error)
      return { error: errorText(error), summary: null }
    }
  }

  async function perform(
    { key, schedule }: ScheduledJob,
    { startKey, workAt }: RunStart,
  ): Promise<void> {
    let runKey = newKey()
    let at = now()
    let isOpened = false
    try {
      isOpened = await runs.start({
        at,
        intervalMinutes: schedule.hour === undefined ? 60 : 24 * 60,
        job: key,
        runKey,
        startKey,
      })
      if (!isOpened) return
      let { error, summary } = await attempt(key, workAt ?? at)
      await runs.finish(key, runKey, {
        at: now(),
        error,
        outcome: error === null ? 'ok' : 'failed',
        summary,
      })
    } catch (error) {
      /* The record itself failed: the page says an opened run never reported, the log says why. */
      reportFailure(`A run of ${key} was not recorded`, error)
      if (startKey !== undefined && !isOpened) await giveUpStart(startKey)
      return
    }
    try {
      await runs.prune(key, at.subtract({ hours: 24 * HISTORY_DAYS }))
    } catch (error) {
      reportFailure(`The old runs of ${key} were not deleted`, error)
    }
  }

  /** A start by hand that opened no run stops waiting for one, so the job can be started again. */
  async function giveUpStart(startKey: string): Promise<void> {
    try {
      await runs.markStartFailed(startKey, now())
    } catch (error) {
      reportFailure('A start by hand was not given up', error)
    }
  }

  /** The run started, or `null` while the job runs or the app stops. */
  function launch(job: ScheduledJob, start: RunStart = {}): Promise<void> | null {
    if (isStopped || running.has(job.key)) return null
    let run = perform(job, start).finally(() => running.delete(job.key))
    running.set(job.key, run)
    return run
  }

  function jobOf(key: JobKey): ScheduledJob {
    let job = jobs.find((candidate) => candidate.key === key)
    if (job === undefined) throw new Error(`No job is named ${key}`)
    return job
  }

  async function isDue(job: ScheduledJob): Promise<boolean> {
    let last = await runs.latestScheduled(job.key)
    let time = latestTime(job.schedule, now())
    if (last === null) return Temporal.Instant.compare(time, createdAt) >= 0
    if (Temporal.Instant.compare(last.startedAt, time) < 0) return true
    return (
      job.resumesAfter !== undefined &&
      last.finishedAt === null &&
      Temporal.Instant.compare(last.startedAt.add(job.resumesAfter), now()) <= 0
    )
  }

  return {
    async runDue() {
      await Promise.all(
        jobs.map(async (job) => {
          if (!running.has(job.key) && (await isDue(job))) void launch(job)
        }),
      )
    },

    async runNow(key, by) {
      let job = jobOf(key)
      if (isStopped || running.has(key)) return
      let at = now()
      let startKey = newKey()
      let isRequested = await runs.requestStart({
        at,
        by,
        job: key,
        pendingSince: at.subtract({ minutes: RUN_LIMIT_MINUTES }),
        startKey,
      })
      if (!isRequested) return
      /* The schedule may have started the job while the request was written. */
      if (launch(job, { startKey }) === null) await runs.markStartFailed(startKey, now())
    },

    async runScheduled(key, workAt) {
      await launch(jobOf(key), { workAt })
    },

    async stop() {
      isStopped = true
      await Promise.all(running.values())
    },
  }
}
