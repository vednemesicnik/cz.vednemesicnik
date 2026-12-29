import type { Database } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

/*
 * How the store takes its turn on the one connection. Every public method is one turn; the
 * functions under it take the handle they are given and never ask for a turn of their own, since a
 * turn inside another waits for itself.
 */

/**
 * One read, in the queue with the writes. A transaction shows its unfinished rows to everybody on
 * its connection, and an invoice is put together from several queries: read beside a write, it
 * could come out without its lines.
 */
export function readInTurn<T>(
  database: Database,
  read: (database: Database) => Promise<T>,
): Promise<T> {
  return oneAtATime(database, () => read(database))
}

/** One write: a transaction, so it is stored whole or not at all. */
export function writeInTurn<T>(
  database: Database,
  write: (transaction: Database) => Promise<T>,
): Promise<T> {
  return oneAtATime(database, () => database.transaction(write))
}
