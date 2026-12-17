type StoppableServer = {
  stop(closeActiveConnections?: boolean): Promise<void>
}

type ShutdownOptions = {
  exit?: (code: number) => void
  exitMilliseconds?: number
  graceMilliseconds?: number
  onShutdown?: () => Promise<void>
  server: StoppableServer
  signals?: readonly NodeJS.Signals[]
  subscribe?: (signal: NodeJS.Signals, listener: () => void) => void
}

/**
 * Stops the server on SIGTERM or SIGINT and ends the process.
 *
 * The server takes no new connection, closes the idle ones at once and lets requests in flight
 * finish. What else must stop (each app's jobs and database) stops at the same time, not after
 * the server. The process exits once both are done. Requests still open when the grace period
 * runs out are cut, and the process exits a moment later whatever is left, inside Fly's
 * five-second kill timeout.
 *
 * @param options.server The served server, which `stop()` drains and `stop(true)` cuts.
 * @param options.onShutdown What else to stop; a rejection is logged and still exits.
 * @param options.graceMilliseconds How long open requests get; 4 s by default.
 * @param options.exitMilliseconds When the process exits regardless; 4.5 s by default.
 * @param options.exit, options.subscribe, options.signals Replaced in tests.
 */
export function registerShutdown({
  exit = (code) => process.exit(code),
  exitMilliseconds = 4500,
  graceMilliseconds = 4000,
  onShutdown = async () => {},
  server,
  signals = ['SIGTERM', 'SIGINT'],
  subscribe = (signal, listener) => process.once(signal, listener),
}: ShutdownOptions): void {
  let isShuttingDown = false

  const shutdown = () => {
    if (isShuttingDown) return
    isShuttingDown = true

    let isServerStopped = false

    const grace = setTimeout(() => {
      if (isServerStopped) return
      console.warn(
        '[server] open requests outlived the grace period, closing them',
      )
      server.stop(true).catch(() => {})
    }, graceMilliseconds)
    grace.unref()

    const limit = setTimeout(() => {
      console.warn(
        isServerStopped
          ? '[server] the apps outlived the shutdown limit, exiting'
          : '[server] connections outlived the shutdown limit, exiting',
      )
      exit(0)
    }, exitMilliseconds)
    limit.unref()

    Promise.all([
      server
        .stop()
        .catch(console.error)
        .finally(() => {
          isServerStopped = true
        }),
      onShutdown().catch(console.error),
    ]).then(() => {
      clearTimeout(grace)
      clearTimeout(limit)
      exit(0)
    })
  }

  for (const signal of signals) subscribe(signal, shutdown)
}
