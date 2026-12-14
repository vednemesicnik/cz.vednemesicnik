import { randomUUID } from 'node:crypto'
import { RUN_LIMIT_MINUTES, type StartedBy } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { latestTime } from '@vednemesicnik/server-kit/jobs/job-schedule.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { HISTORY_DAYS } from '@vednemesicnik/ui/public/job-labels.ts'

import type { JobRunStore } from '../data/job-runs.server.ts'
import type { JobWork } from './job-work.server.ts'
import type { JobKey, ScheduledJob } from './jobs.ts'

/**
 * Runs the jobs in the app's process and records every run (`architecture.md` § Background jobs).
 * A job never runs twice at once, whoever starts it, and the jobs do not wait for one another.
 */
export type JobRunner = {
  /**
   * Starts every job whose time has come since its last scheduled run and answers once they are
   * started, not done. A time missed while the process was down is made up for here, once however
   * many were missed; a job that never ran waits for its first time after the process started.
   */
  runDue(): Promise<void>
  /** _Spustit teď_: starts the job once and records who asked. Nothing when it already runs. */
  runNow(job: JobKey, by: StartedBy): Promise<void>
  /** Runs the job once as its schedule would and waits for its end. */
  runScheduled(job: JobKey): Promise<void>
  /** Starts nothing more and waits for what runs, so the database can close after it. */
  stop(): Promise<void>
}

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

  /** The run's outcome: what the job threw, or `null`. */
  async function attempt(job: JobKey, at: Temporal.Instant): Promise<string | null> {
    try {
      await work[job](at)
      return null
    } catch (error) {
      reportFailure(`${job} failed`, error)
      return errorText(error)
    }
  }

  async function perform({ key, schedule }: ScheduledJob, startKey?: string): Promise<void> {
    let runKey = randomUUID()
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
      let error = await attempt(key, at)
      await runs.finish(key, runKey, {
        at: now(),
        error,
        outcome: error === null ? 'ok' : 'failed',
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
  function launch(job: ScheduledJob, startKey?: string): Promise<void> | null {
    if (isStopped || running.has(job.key)) return null
    let run = perform(job, startKey).finally(() => running.delete(job.key))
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
    return last === null
      ? Temporal.Instant.compare(time, createdAt) >= 0
      : Temporal.Instant.compare(last.startedAt, time) < 0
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
      let startKey = randomUUID()
      let isRequested = await runs.requestStart({
        at,
        by,
        job: key,
        pendingSince: at.subtract({ minutes: RUN_LIMIT_MINUTES }),
        startKey,
      })
      if (!isRequested) return
      /* The schedule may have started the job while the request was written. */
      if (launch(job, startKey) === null) await runs.markStartFailed(startKey, now())
    },

    async runScheduled(key) {
      await launch(jobOf(key))
    },

    async stop() {
      isStopped = true
      await Promise.all(running.values())
    },
  }
}
