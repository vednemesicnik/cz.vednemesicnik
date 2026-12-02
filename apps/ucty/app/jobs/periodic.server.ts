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

  function tick() {
    running = run().then(
      () => {},
      (error) => {
        console.error(`[jobs] ${options.failure}`, error)
        options.reportError(error, 'jobs')
      },
    )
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
