import type { Database } from 'remix/data-table'

import { dateHad, isCancellationPending } from '../domain/cancellation.ts'
import type { NewsDate, Standing } from '../domain/guest-news.ts'
import { eventsOf } from './calendar-events.server.ts'
import { stateIn } from './meeting-moves.server.ts'
import { meetings } from './schema.generated.ts'

/** How a meeting stands for the people invited to it, with what an e-mail about it needs. */
export type MeetingStanding = {
  cancelledAt: Temporal.Instant | null
  hasGuestNews: boolean
  /** Whether the meeting's event has a Meet link, or one to come. */
  hasMeet: boolean
  /** The organiser's cancellation waits for the calendar, so the meeting may end any moment. */
  isCancelling: boolean
  organiser: string
  /** `null` once the meeting took place or the app gave it up: nobody is told anything then. */
  standing: Standing | null
}

function dateOnly(window: NewsDate | null): NewsDate | null {
  return window === null ? null : { endsAt: window.endsAt, startsAt: window.startsAt }
}

/** Reads how meeting `key` stands at `at`, inside the caller's transaction; `null` for no such one. */
export async function readStanding(
  database: Database,
  key: string,
  at: Temporal.Instant,
): Promise<MeetingStanding | null> {
  let meeting = await database.find(meetings, { key })
  let state = await stateIn(database, key, at)
  if (meeting === null || state === null) return null
  let { deleted, event } = await eventsOf(database, key)

  let standing: Standing | null = null
  if (state === 'confirmed' && event !== null) {
    let { endsAt, startsAt } = event
    standing = { arrangement: { endsAt, place: meeting.place, startsAt }, kind: 'confirmed' }
  } else if (state === 'cancelled' && !meeting.is_abandoned) {
    let had = dateHad({ confirmedEvent: event, deletedEvent: deleted })
    standing = { date: dateOnly(had), kind: 'cancelled' }
  } else if (state === 'voting' || state === 'pick') {
    standing = { date: dateOnly(deleted), kind: 'open' }
  }
  return {
    cancelledAt: meeting.cancelled_at === null ? null : Temporal.Instant.from(meeting.cancelled_at),
    hasGuestNews: meeting.has_guest_news,
    hasMeet: event?.hasMeet ?? false,
    isCancelling: isCancellationPending({ confirmedEvent: event, state }),
    organiser: meeting.organiser_email,
    standing,
  }
}
