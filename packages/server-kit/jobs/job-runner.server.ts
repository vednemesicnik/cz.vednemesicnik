import { HISTORY_DAYS } from '@vednemesicnik/ui/public/job-labels.ts'

import { newKey } from '../key.server.ts'
import type { ReportError } from '../report.ts'
import { RUN_LIMIT_MINUTES, type StartedBy } from './job-run.ts'
import type { JobRunStore } from './job-runs.server.ts'
import { intervalMinutesOf, isPastMakingUp, latestTime } from './job-schedule.ts'
import type { Reading, RunMeter } from './run-meter.server.ts'
import type { JobReport, JobWork, ScheduledJob } from './scheduled-job.ts'

/**
 * Runs an app's own jobs in its process and records every run.
 * A job never runs twice at once, whoever starts it, and the jobs do not wait for one another.
 */
export type JobRunner<Key extends string = string> = {
  /**
   * Starts every job whose time has come since its last scheduled run and answers once they are
   * started, not done. A time missed while the process was down is made up for here, once however
   * many were missed; a job that never ran waits for its first time after the process started. A
   * scheduled run the process died in is started again after the job's `resumesAfter`. Neither
   * happens past the schedule's `madeUpWithin`.
   */
  runDue(): Promise<void>
  /**
   * _Spustit teď_: starts the job once and records who asked. Nothing when it already runs, or when
   * its scheduled run waits in the meter's quiet window and is about to.
   */
  runNow(job: Key, by: StartedBy): Promise<void>
  /**
   * Runs the job once as its schedule would and waits for its end. `workAt` is the moment the job
   * works as if it were, the present without it; the run is recorded at the present either way.
   */
  runScheduled(job: Key, workAt?: Temporal.Instant): Promise<void>
  /** Starts nothing more and waits for what runs, so the database can close after it. */
  stop(): Promise<void>
}

/** `startKey` names the start by hand the run answers, `workAt` the moment the job works at. */
type RunStart = { startKey?: string; workAt?: Temporal.Instant }

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function createJobRunner<Key extends string>({
  jobs,
  meter,
  now,
  reportError,
  runs,
  work,
}: {
  jobs: readonly ScheduledJob<Key>[]
  /**
   * Measures what each run costs the process, for an app whose `job_runs` keep it. A run then starts
   * after the meter's quiet window.
   */
  meter?: RunMeter
  now: () => Temporal.Instant
  reportError: ReportError
  runs: JobRunStore
  work: JobWork<Key>
}): JobRunner<Key> {
  let createdAt = now()
  let running = new Map<Key, Promise<void>>()
  let isStopped = false
  let stopping = new AbortController()

  function reportFailure(message: string, error: unknown): void {
    console.error(`[jobs] ${message}`, error)
    reportError(error, 'jobs')
  }

  /** What the job says of its run, or what it threw. */
  async function attempt(job: Key, at: Temporal.Instant): Promise<JobReport> {
    try {
      return (await work[job](at)) ?? { error: null, summary: null }
    } catch (error) {
      reportFailure(`${job} failed`, error)
      return { error: errorText(error), summary: null }
    }
  }

  async function measuredBy(
    job: Key,
    quiet: Reading | null,
    work: () => Promise<JobReport>,
  ): Promise<{ measurement?: string; report: JobReport }> {
    if (meter === undefined) return { report: await work() }
    return meter.measure(job, quiet, work)
  }

  async function perform(
    { key, schedule }: ScheduledJob<Key>,
    { startKey, workAt }: RunStart,
  ): Promise<void> {
    let runKey = newKey()
    let quiet: Reading | null = null
    if (meter !== undefined) {
      quiet = await meter.watchQuiet(key, stopping.signal)
      /* The app stops: the schedule makes up for the run, and a start by hand waits for none. */
      if (isStopped) {
        if (startKey !== undefined) await giveUpStart(startKey)
        return
      }
    }
    let at = now()
    let isOpened = false
    try {
      isOpened = await runs.start({
        at,
        intervalMinutes: intervalMinutesOf(schedule),
        job: key,
        runKey,
        startKey,
      })
      if (!isOpened) return
      let measured = await measuredBy(key, quiet, () => attempt(key, workAt ?? at))
      let { error, summary } = measured.report
      await runs.finish(key, runKey, {
        at: now(),
        error,
        measurement: measured.measurement,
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
  function launch(job: ScheduledJob<Key>, start: RunStart = {}): Promise<void> | null {
    if (isStopped || running.has(job.key)) return null
    let run = perform(job, start).finally(() => running.delete(job.key))
    running.set(job.key, run)
    return run
  }

  function jobOf(key: Key): ScheduledJob<Key> {
    let job = jobs.find((candidate) => candidate.key === key)
    if (job === undefined) throw new Error(`No job is named ${key}`)
    return job
  }

  async function isDue(job: ScheduledJob<Key>): Promise<boolean> {
    let last = await runs.latestScheduled(job.key)
    let time = latestTime(job.schedule, now())
    if (isPastMakingUp(job.schedule, time, now())) return false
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
      stopping.abort()
      await Promise.all(running.values())
    },
  }
}
