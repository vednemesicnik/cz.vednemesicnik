import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { Details, DetailTexts } from '../domain/detail-texts.ts'
import { pragueInstant, stamp } from '../domain/time.ts'
import { DELETE_PENDING } from './event-delete.server.ts'
import { stateIn } from './meeting-moves.server.ts'

/**
 * The organiser's changes of a confirmed meeting's texts, each written before Google is called
 * (`architecture.md` § Changing a confirmed meeting's details). The event carries the id of the
 * last one that landed, and whoever stores the event as read with it stores its texts too. A row is
 * a change nobody knows the end of, sent under the event's stored `etag`: once that moves on, the
 * change has landed or never can, and the row goes.
 */

type EventOf = { eventId: string; key: string }

/** What a confirmed meeting and its event say at one moment. */
export type DetailsNow = {
  details: Details
  etag: string | null
  /** A change was sent that nobody knows the end of: it may land yet. */
  mayLand: boolean
}

export type EventDetailChangeStore = {
  /**
   * Writes the change about to be sent under `etag`, in one guarded transaction: the meeting is
   * confirmed, the event is its live one with that `etag`, has not ended and is not being deleted.
   * Its id, or `null` when any of it holds no more.
   */
  begin(
    begun: EventOf & { at: Temporal.Instant; etag: string; texts: DetailTexts },
  ): Promise<string | null>
  /** Takes out the change `changeId`, which the calendar answered it did not make. */
  forget(changeId: string): Promise<void>
  /** The meeting's texts with its live event `eventId`, read at once; `null` without that event. */
  now(event: EventOf): Promise<DetailsNow | null>
}

/**
 * Ends the changes sent under the `etag` the event had until now, inside the transaction that stores
 * the next one: the texts of the one `changeId` names are written into meeting `key`, and every row
 * of the event goes. An id of no such change writes nothing.
 */
export async function endDetailChanges(
  db: Database,
  { changeId, eventId, key }: EventOf & { changeId: string | null },
): Promise<void> {
  let found = await db.exec(
    sql`SELECT event_detail_changes.title, event_detail_changes.description,
        event_detail_changes.place
      FROM event_detail_changes
      JOIN calendar_events ON calendar_events.id = event_detail_changes.calendar_event_id
      WHERE event_detail_changes.id = ${changeId} AND calendar_events.meeting_key = ${key}
        AND calendar_events.event_id = ${eventId}`,
  )
  let change = found.rows?.[0]
  if (change !== undefined) {
    let text = (name: string) => (typeof change[name] === 'string' ? change[name] : null)
    await db.exec(
      sql`UPDATE meetings SET title = COALESCE(${text('title')}, title),
          description = COALESCE(${text('description')}, description),
          place = COALESCE(${text('place')}, place)
        WHERE key = ${key}`,
    )
  }
  await db.exec(
    sql`DELETE FROM event_detail_changes WHERE calendar_event_id IN (
        SELECT id FROM calendar_events WHERE meeting_key = ${key} AND event_id = ${eventId})`,
  )
}

export function createEventDetailChangeStore(database: Database): EventDetailChangeStore {
  return {
    begin({ at, etag, eventId, key, texts }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<string | null> => {
          if ((await stateIn(db, key, at)) !== 'confirmed') return null
          let found = await db.exec(
            sql`SELECT id, ends_at FROM calendar_events
              WHERE meeting_key = ${key} AND event_id = ${eventId} AND status = 'created'
                AND etag = ${etag} AND deleted_at IS NULL AND NOT ${DELETE_PENDING}`,
          )
          let row = found.rows?.[0]
          if (row === undefined) return null
          let endsAt = Temporal.PlainDateTime.from(String(row['ends_at']))
          if (Temporal.Instant.compare(pragueInstant(endsAt), at) <= 0) return null

          let id = newRowId()
          await db.exec(
            sql`INSERT INTO event_detail_changes (id, calendar_event_id, title, description, place,
                sent_at)
              VALUES (${id}, ${String(row['id'])}, ${texts.title ?? null},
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

    async now({ eventId, key }) {
      let found = await database.exec(
        sql`SELECT meetings.title, meetings.description, meetings.place, calendar_events.etag,
            EXISTS (SELECT 1 FROM event_detail_changes
              WHERE calendar_event_id = calendar_events.id) AS may_land
          FROM meetings JOIN calendar_events ON calendar_events.meeting_key = meetings.key
          WHERE meetings.key = ${key} AND calendar_events.event_id = ${eventId}
            AND calendar_events.status = 'created' AND calendar_events.deleted_at IS NULL`,
      )
      let row = found.rows?.[0]
      if (row === undefined) return null
      return {
        details: {
          description: String(row['description']),
          place: String(row['place']),
          title: String(row['title']),
        },
        etag: typeof row['etag'] === 'string' ? row['etag'] : null,
        mayLand: row['may_land'] === 1,
      }
    },
  }
}
