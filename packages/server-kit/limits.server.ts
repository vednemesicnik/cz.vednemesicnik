import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { oneAtATime } from './database.server.ts'
import { stamp } from './stamp.ts'

/**
 * The counters of an app's limits, one row per counted event in its `limit_events` table:
 *
 * ```sql
 * CREATE TABLE limit_events (
 *   id TEXT PRIMARY KEY NOT NULL,
 *   kind TEXT NOT NULL CHECK (kind IN (…the app's kinds…)),
 *   key TEXT NOT NULL,
 *   at TEXT NOT NULL
 * ) STRICT;
 * CREATE INDEX limit_events_lookup ON limit_events (kind, key, at);
 * ```
 *
 * Which kinds there are, what a key is and how long a row is kept are the app's. A place taken
 * stays taken when what it was for then fails, so the limits err on the side of letting less
 * through.
 *
 * An app whose table still counts its rows (`id INTEGER PRIMARY KEY`) passes no `newId`, and
 * SQLite numbers the row.
 */

export type Limit = { cap: number; window: Temporal.Duration }

/** The cap's key: one counter for the whole app. */
export const WHOLE_APP = ''

export type LimitStore<Kind extends string> = {
  /**
   * When a place under the limit frees up for `key`: the moment the oldest event in the window
   * leaves it. `at` itself when one is free.
   */
  nextFreeAt(kind: Kind, key: string, limit: Limit, at: Temporal.Instant): Promise<Temporal.Instant>
  /**
   * Takes a place under the limit for `key`, or none when the window is full. Counting and
   * taking are one step for the whole app, so requests in parallel cannot all pass one count.
   */
  reserve(kind: Kind, key: string, limit: Limit, at: Temporal.Instant): Promise<boolean>
  /** Deletes the events older than `before`. Answers how many went. */
  sweep(before: Temporal.Instant): Promise<number>
}

/** @param options.newId Makes a new row's ID, as the app makes its own. */
export function createLimitStore<Kind extends string>(
  database: Database,
  { newId }: { newId?: () => string } = {},
): LimitStore<Kind> {
  async function eventsSince(kind: Kind, key: string, since: Temporal.Instant) {
    let result = await database.exec(
      sql`SELECT at FROM limit_events
          WHERE kind = ${kind} AND key = ${key} AND at > ${stamp(since)} ORDER BY at`,
    )
    return (result.rows ?? []).map((row) => Temporal.Instant.from(String(row['at'])))
  }

  return {
    async nextFreeAt(kind, key, limit, at) {
      let events = await eventsSince(kind, key, at.subtract(limit.window))
      let freeing = events[events.length - limit.cap]
      return events.length < limit.cap || freeing === undefined ? at : freeing.add(limit.window)
    },

    reserve(kind, key, limit, at) {
      return oneAtATime(database, async () => {
        let events = await eventsSince(kind, key, at.subtract(limit.window))
        if (events.length >= limit.cap) return false
        await database.exec(
          newId === undefined
            ? sql`INSERT INTO limit_events (kind, key, at) VALUES (${kind}, ${key}, ${stamp(at)})`
            : sql`INSERT INTO limit_events (id, kind, key, at)
                VALUES (${newId()}, ${kind}, ${key}, ${stamp(at)})`,
        )
        return true
      })
    },

    sweep(before) {
      return oneAtATime(database, async () => {
        let result = await database.exec(sql`DELETE FROM limit_events WHERE at < ${stamp(before)}`)
        return result.affectedRows ?? 0
      })
    },
  }
}
