import type { Database } from 'remix/data-table'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { slots } from './schema.generated.ts'

/** A meeting's proposed dates, each a start on the Prague wall clock (`architecture.md` § Data model). */

export type Slot = { id: string; startsAt: Temporal.PlainDateTime }

/** A time on the wall clock as stored, `2026-12-01T18:00`. */
export function wallClock(time: Temporal.PlainDateTime): string {
  return time.toString({ smallestUnit: 'minute' })
}

/** The dates of meeting `key`, the earliest first; no two start at one time. */
export async function slotsOf(database: Database, key: string): Promise<Slot[]> {
  let rows = await database.findMany(slots, {
    orderBy: ['starts_at', 'asc'],
    where: { meeting_key: key },
  })
  return rows.map((row) => ({ id: row.id, startsAt: Temporal.PlainDateTime.from(row.starts_at) }))
}

export async function insertSlots(
  database: Database,
  key: string,
  starts: readonly Temporal.PlainDateTime[],
): Promise<void> {
  for (let start of starts) {
    await database.create(slots, {
      id: newRowId(),
      meeting_key: key,
      starts_at: wallClock(start),
    })
  }
}
