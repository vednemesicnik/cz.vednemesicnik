import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

export type PeriodicJob = {
  /** Stops the timer and waits for a run in progress, so the database can close after it. */
  stop(): Promise<void>
}

/**
 * Runs `run` once now and then every `intervalMs`, in the app's process (architecture
 * § Background work). A failure is logged and reported, and the next run tries again; the timer
 * never keeps the process alive.
 *
 * @param failure The log line's words for what did not happen.
 */
export function startPeriodicJob(
  run: () => Promise<unknown>,
  options: { failure: string; intervalMs: number; reportError: ReportError },
): PeriodicJob {
  let running: Promise<void> = Promise.resolve()
  let isRunning = false

  /* A run that outlasts the interval is never joined by the next one: that tick is skipped, so
     `running` is always the one run `stop()` has to wait for. */
  function tick() {
    if (isRunning) return
    isRunning = true
    // A run that throws before its promise is a failure like any other, never a stuck job.
    running = new Promise<unknown>((resolve) => resolve(run()))
      .then(
        () => {},
        (error) => {
          console.error(`[jobs] ${options.failure}`, error)
          options.reportError(error, 'jobs')
        },
      )
      .finally(() => {
        isRunning = false
      })
  }

  tick()
  let timer = setInterval(tick, options.intervalMs)
  timer.unref()

  return {
    async stop() {
      clearInterval(timer)
      await running
    },
  }
}
