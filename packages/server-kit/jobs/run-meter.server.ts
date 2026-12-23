import { AsyncLocalStorage } from 'node:async_hooks'
import { monitorEventLoopDelay } from 'node:perf_hooks'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Database } from 'remix/data-table'

import { observeWrites } from '../database.server.ts'
import type { ReportError } from '../report.ts'
import type { JobRunStore } from './job-runs.server.ts'

/** What a stretch of time cost everybody else in the process, in milliseconds. */
export type Reading = {
  /** How late the event loop came to its work: every app on the host waits this long. */
  delayMaximum: number
  delayMedian: number
  delayP99: number
  /** The longest a write that was not the run's own waited for its turn in the app's queue. */
  writeWait: number
}

/** The run beside the window before it; `quiet` is `null` when another job worked in the window. */
export type Measurement = { quiet: Reading | null; run: Reading }

/**
 * Measures what the runs of an app's jobs cost the process, against a quiet window just before
 * each: a run is judged by how much worse it makes things. Its own failure never fails a run.
 */
export type RunMeter = {
  /**
   * Reads the window before a run, as long as the job's last run took, within limits. `null` when
   * the window was not quiet, or when `stopped` ended it.
   */
  watchQuiet(job: string, stopped: AbortSignal): Promise<Reading | null>
  /** Does the work and reads what it cost, as JSON for the run's record; a dear run is reported. */
  measure<T>(
    job: string,
    quiet: Reading | null,
    work: () => Promise<T>,
  ): Promise<{ measurement?: string; report: T }>
}

/**
 * The monitor samples the loop by a timer of this length, which its figures include. A delay in its
 * first and last interval goes unseen, so a run is watched from a little before to a little after.
 */
const RESOLUTION = 10
const MARGIN = 3 * RESOLUTION

/** How long the quiet window lasts at least and at most: the job waits for it, also by hand. */
const WINDOW = { longest: 60_000, shortest: 5000 }

/** Past these a run is reported; both are below what a person notices on a page. */
const WORSE_DELAY_LIMIT = 50
const WRITE_WAIT_LIMIT = 100

/** What the run did over the limits, in words for the report; `null` for one within them. */
export function excessOf({ quiet, run }: Measurement): string | null {
  let excesses: string[] = []
  if (quiet !== null && run.delayP99 - quiet.delayP99 > WORSE_DELAY_LIMIT) {
    excesses.push(
      `held the event loop for ${run.delayP99} ms at p99, ${quiet.delayP99} ms in the quiet window`,
    )
  }
  if (run.writeWait > WRITE_WAIT_LIMIT) {
    excesses.push(`made another write wait ${run.writeWait} ms`)
  }
  return excesses.length === 0 ? null : excesses.join(' and ')
}

function rounded(milliseconds: number): number {
  return Math.round(milliseconds * 10) / 10
}

export function createRunMeter({
  database,
  reportError,
  runs,
  window = WINDOW,
}: {
  database: Database
  reportError: ReportError
  runs: Pick<JobRunStore, 'latest'>
  window?: { longest: number; shortest: number }
}): RunMeter {
  /** The run whose work the code runs in, so that a write knows whose it is. */
  let ownRun = new AsyncLocalStorage<symbol>()
  let working = 0
  let started = 0

  function reportFailure(message: string, error: unknown): void {
    console.error(`[jobs] ${message}`, error)
    reportError(error, 'jobs')
  }

  /** Reads until it is told to stop; `run` is the one whose own writes do not count. */
  function startReading(run?: symbol): () => Reading {
    let delays = monitorEventLoopDelay({ resolution: RESOLUTION })
    delays.enable()
    let writeWait = 0
    let stopObserving = observeWrites(database, (waited) => {
      if (run === undefined || ownRun.getStore() !== run) writeWait = Math.max(writeWait, waited)
    })
    let delay = (nanoseconds: number) => rounded(Math.max(0, nanoseconds / 1e6 - RESOLUTION))
    return () => {
      delays.disable()
      stopObserving()
      return {
        delayMaximum: delay(delays.max),
        delayMedian: delay(delays.percentile(50)),
        delayP99: delay(delays.percentile(99)),
        writeWait: rounded(writeWait),
      }
    }
  }

  async function windowLength(job: string): Promise<number> {
    let last = await runs.latest(job)
    if (last === null || last.finishedAt === null) return window.shortest
    let length = last.finishedAt.since(last.startedAt).total('milliseconds')
    return Math.min(Math.max(length, window.shortest), window.longest)
  }

  /** Ends the reading of a run that is over, and reports one that cost too much. */
  async function measurementOf(
    job: string,
    quiet: Reading | null,
    stopReading: (() => Reading) | null,
  ): Promise<string | undefined> {
    if (stopReading === null) return undefined
    try {
      await sleep(MARGIN)
      let measurement: Measurement = { quiet, run: stopReading() }
      let excess = excessOf(measurement)
      if (excess !== null) reportFailure(`${job} cost too much`, new Error(`${job} ${excess}`))
      return JSON.stringify(measurement)
    } catch (error) {
      reportFailure(`The run of ${job} was not measured`, error)
      return undefined
    }
  }

  return {
    async watchQuiet(job, stopped) {
      let stopReading: (() => Reading) | null = null
      try {
        let length = await windowLength(job)
        let startedBefore = started
        let isQuiet = working === 0
        stopReading = startReading()
        await sleep(length, undefined, { signal: stopped })
        return isQuiet && started === startedBefore ? stopReading() : null
      } catch (error) {
        if (!stopped.aborted) reportFailure(`The window before ${job} was not measured`, error)
        return null
      } finally {
        stopReading?.()
      }
    },

    async measure(job, quiet, work) {
      let run = Symbol(job)
      let stopReading: (() => Reading) | null = null
      started += 1
      working += 1
      try {
        stopReading = startReading(run)
        await sleep(MARGIN)
      } catch (error) {
        reportFailure(`The run of ${job} was not measured`, error)
      }
      try {
        let report = await ownRun.run(run, work)
        return { measurement: await measurementOf(job, quiet, stopReading), report }
      } finally {
        working -= 1
        stopReading?.()
      }
    },
  }
}
