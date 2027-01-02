import type { Database } from 'remix/data-table'
import { and, eq, inList, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { Details, DetailTexts } from '../domain/detail-texts.ts'
import { pragueInstant, stamp } from '../domain/time.ts'
import { isLiveEvent, NO_DELETE_PENDING } from './event-delete.server.ts'
import { markGuestNews } from './guest-news-mark.server.ts'
import { stateIn } from './meeting-moves.server.ts'
import { calendarEvents, eventDetailChanges, meetings } from './schema.generated.ts'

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
 * of the event goes. An id of no such change writes nothing. Of the texts only another place is news
 * to the guests (`guest-notices.server.ts`).
 */
export async function endDetailChanges(
  transaction: Database,
  { changeId, eventId, key }: EventOf & { changeId: string | null },
): Promise<void> {
  let events = await transaction.findMany(calendarEvents, {
    where: { event_id: eventId, meeting_key: key },
  })
  let isOfEvent = inList(
    eventDetailChanges.calendar_event_id,
    events.map((event) => event.id),
  )
  let sent = await transaction.findMany(eventDetailChanges, { where: isOfEvent })
  let change = sent.find((each) => each.id === changeId)
  let meeting = await transaction.find(meetings, { key })
  if (change !== undefined && meeting !== null) {
    await transaction.update(
      meetings,
      { key },
      {
        description: change.description ?? meeting.description,
        place: change.place ?? meeting.place,
        title: change.title ?? meeting.title,
      },
    )
    if (change.place !== null && change.place !== meeting.place) {
      await markGuestNews(transaction, key)
    }
  }
  await transaction.deleteMany(eventDetailChanges, { where: isOfEvent })
}

export function createEventDetailChangeStore(database: Database): EventDetailChangeStore {
  return {
    begin({ at, etag, eventId, key, texts }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<string | null> => {
          if ((await stateIn(transaction, key, at)) !== 'confirmed') return null
          let event = await transaction.findOne(calendarEvents, {
            where: and(
              isLiveEvent({ eventId, key }),
              eq(calendarEvents.etag, etag),
              NO_DELETE_PENDING,
            ),
          })
          if (event === null) return null
          let endsAt = Temporal.PlainDateTime.from(event.ends_at)
          if (Temporal.Instant.compare(pragueInstant(endsAt), at) <= 0) return null

          let id = newRowId()
          await transaction.create(eventDetailChanges, {
            calendar_event_id: event.id,
            description: texts.description ?? null,
            id,
            place: texts.place ?? null,
            sent_at: stamp(at),
            title: texts.title ?? null,
          })
          return id
        }),
      )
    },

    async forget(changeId) {
      await oneAtATime(database, () => database.delete(eventDetailChanges, changeId))
    },

    async now({ eventId, key }) {
      /* One query, so that no change of the event comes between its parts. */
      let found = await database.exec(
        sql`SELECT meetings.title, meetings.description, meetings.place, calendar_events.etag,
            EXISTS (SELECT 1 FROM event_detail_changes
              WHERE calendar_event_id = calendar_events.id) AS may_land
          FROM meetings JOIN calendar_events ON calendar_events.meeting_key = meetings.key
          WHERE meetings.key = ${key} AND calendar_events.event_id = ${eventId}
            AND calendar_events.status = 'created' AND calendar_events.deleted_at IS NULL`,
      )
      let [row] = found.rows ?? []
      if (row === undefined) return null
      let now = readRow('meetings', row)
      return {
        details: {
          description: now.text('description'),
          place: now.text('place'),
          title: now.text('title'),
        },
        etag: now.optionalText('etag'),
        mayLand: now.bool('may_land'),
      }
    },
  }
}
