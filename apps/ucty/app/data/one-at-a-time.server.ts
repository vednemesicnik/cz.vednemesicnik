/*
 * The app's one SQLite connection runs one transaction at a time: a second `BEGIN` while another
 * request's transaction waits on an `await` fails with _cannot start a transaction within a
 * transaction_, and a lone write in the meantime joins that transaction and rolls back with it.
 * One process holds the database, so a chain of promises is the whole of the lock. Every write of
 * the app's stores waits its turn here; a function in the chain must never wait on another, or
 * both wait forever.
 */
let queue: Promise<unknown> = Promise.resolve()

/** Runs `run` once everything queued before it has settled. */
export function oneAtATime<T>(run: () => Promise<T>): Promise<T> {
  let current = queue.then(run, run)
  queue = current.catch(() => undefined)
  return current
}
