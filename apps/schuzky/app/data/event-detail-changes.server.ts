import { randomUUID } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import type { DetailTexts } from '../domain/detail-texts.ts'
import { pragueInstant, stamp } from '../domain/time.ts'
import { DELETE_PENDING } from './event-delete.server.ts'
import { stateIn } from './meeting-moves.server.ts'

/**
 * The organiser's changes of a confirmed meeting's texts, each written before Google is called
 * (`architecture.md` § Changing a confirmed meeting's details). The event carries the id of the
 * last one that landed, and whoever stores the event as read with it stores its texts too. A row is
 * a change nobody knows the end of yet: it goes once its texts are the meeting's, once a later one
 * landed, and once the calendar said that it changed nothing.
 */

type EventOf = { eventId: string; key: string }

export type EventDetailChangeStore = {
  /**
   * Writes the change about to be sent, in one guarded transaction: the meeting is confirmed, the
   * event is its live one, has not ended and is not being deleted. Its id, or `null` when any of it
   * holds no more.
   */
  begin(begun: EventOf & { at: Temporal.Instant; texts: DetailTexts }): Promise<string | null>
  /** Takes out the change `changeId`, which the calendar answered it did not make. */
  forget(changeId: string): Promise<void>
  /** Whether the begun change `changeId` has reached the event and the meeting. */
  hasLanded(changeId: string): Promise<boolean>
  /** Whether a change of the event was sent that nobody knows the end of: it may land yet. */
  isAnyUnknown(event: EventOf): Promise<boolean>
}

/**
 * Writes the texts of the change `changeId` into meeting `key`, inside the transaction that stores
 * its event as read with that id, and takes it out with those begun before it, which the event's new
 * `etag` keeps from landing. An id of another event, of no change of the app's or of one written
 * before writes nothing.
 */
export async function applyDetailChange(
  db: Database,
  { changeId, eventId, key }: EventOf & { changeId: string },
): Promise<void> {
  let found = await db.exec(
    sql`SELECT event_detail_changes.rowid AS position, event_detail_changes.calendar_event_id,
        event_detail_changes.title, event_detail_changes.description,
        event_detail_changes.place
      FROM event_detail_changes
      JOIN calendar_events ON calendar_events.id = event_detail_changes.calendar_event_id
      WHERE event_detail_changes.id = ${changeId} AND calendar_events.meeting_key = ${key}
        AND calendar_events.event_id = ${eventId}`,
  )
  let change = found.rows?.[0]
  if (change === undefined) return
  let text = (name: string) => (typeof change[name] === 'string' ? change[name] : null)
  await db.exec(
    sql`UPDATE meetings SET title = COALESCE(${text('title')}, title),
        description = COALESCE(${text('description')}, description),
        place = COALESCE(${text('place')}, place)
      WHERE key = ${key}`,
  )
  await db.exec(
    sql`DELETE FROM event_detail_changes
      WHERE calendar_event_id = ${Number(change['calendar_event_id'])}
        AND rowid <= ${Number(change['position'])}`,
  )
}

export function createEventDetailChangeStore(database: Database): EventDetailChangeStore {
  return {
    begin({ at, eventId, key, texts }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<string | null> => {
          if ((await stateIn(db, key, at)) !== 'confirmed') return null
          let found = await db.exec(
            sql`SELECT id, ends_at FROM calendar_events
              WHERE meeting_key = ${key} AND event_id = ${eventId} AND status = 'created'
                AND deleted_at IS NULL AND NOT ${DELETE_PENDING}`,
          )
          let row = found.rows?.[0]
          if (row === undefined) return null
          let endsAt = Temporal.PlainDateTime.from(String(row['ends_at']))
          if (Temporal.Instant.compare(pragueInstant(endsAt), at) <= 0) return null

          let id = randomUUID()
          await db.exec(
            sql`INSERT INTO event_detail_changes (id, calendar_event_id, title, description, place,
                sent_at)
              VALUES (${id}, ${Number(row['id'])}, ${texts.title ?? null},
                ${texts.description ?? null}, ${texts.place ?? null}, ${stamp(at)})`,
          )
          return id
        }),
      )
    },

    async forget(changeId) {
      await oneAtATime(database, () =>
        database.exec(sql`DELETE FROM event_detail_changes WHERE id = ${changeId}`),
      )
    },

    async hasLanded(changeId) {
      let found = await database.exec(
        sql`SELECT 1 FROM event_detail_changes WHERE id = ${changeId}`,
      )
      return (found.rows ?? []).length === 0
    },

    async isAnyUnknown({ eventId, key }) {
      let found = await database.exec(
        sql`SELECT 1 FROM event_detail_changes
          JOIN calendar_events ON calendar_events.id = event_detail_changes.calendar_event_id
          WHERE calendar_events.meeting_key = ${key} AND calendar_events.event_id = ${eventId}
          LIMIT 1`,
      )
      return (found.rows ?? []).length > 0
    },
  }
}
