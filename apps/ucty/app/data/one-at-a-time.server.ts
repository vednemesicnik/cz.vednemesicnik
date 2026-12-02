/*
 * The app's one SQLite connection runs one transaction at a time: a second `BEGIN` while another
 * request's transaction waits on an `await` fails with _cannot start a transaction within a
 * transaction_. One process holds the database, so a chain of promises is the whole of the lock.
 * Whatever reads and then writes on a count, or opens a transaction, waits its turn here; a
 * function in the chain must never wait on another, or both wait forever.
 */
let queue: Promise<unknown> = Promise.resolve()

/** Runs `run` once everything queued before it has settled. */
export function oneAtATime<T>(run: () => Promise<T>): Promise<T> {
  let current = queue.then(run, run)
  queue = current.catch(() => undefined)
  return current
}
