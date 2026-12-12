import type { Calendar, CalendarEvent, StoredEvent } from './calendar.server.ts'

/**
 * How the fake calendar answers an insert or a delete, switched on `/_fake`: it does what it is
 * asked, refuses it, does it and loses the answer (`loses`), loses the request before anything is
 * done (`drops`), or cannot be reached at all. A read answers in every mode but `unavailable`.
 */
export type FakeCalendarMode = 'answers' | 'drops' | 'loses' | 'refuses' | 'unavailable'

/** One event the fake holds: what the app asked for, and the event as it stands now. */
export type FakeCalendarEntry = {
  asked: CalendarEvent
  isDeleted: boolean
  stored: StoredEvent
}

/** The fake's own calendar, as `schuzky.app@` would write into _Schůzky spolku_. */
export const FAKE_CALENDAR_ID = 'schuzky-spolku@group.calendar.vednemesicnik.test'

/**
 * The calendar for the suite and the fake app: every event inserted, newest last, a switch for
 * how inserts and deletes are answered, and what an organiser can do in Google Calendar by hand: move an
 * event or delete it.
 */
export function createFakeCalendar() {
  let mode: FakeCalendarMode = 'answers'
  let entries = new Map<string, FakeCalendarEntry>()
  let version = 0

  let nextEtag = () => `"${++version}"`

  let calendar: Calendar = {
    async delete(reference) {
      if (mode === 'unavailable') return { reason: 'unavailable', status: 'failed' }
      if (mode === 'refuses') return { reason: 'refused', status: 'failed' }
      if (mode === 'drops') return { status: 'lost' }
      let entry = entries.get(reference.eventId)
      /* Google's 404. */
      if (entry === undefined) return { reason: 'unavailable', status: 'failed' }
      let wasDeleted = entry.isDeleted
      entry.isDeleted = true
      if (mode === 'loses') return { status: 'lost' }
      return { status: wasDeleted ? 'gone' : 'deleted' }
    },

    async insert(event) {
      if (mode === 'unavailable') return { reason: 'unavailable', status: 'failed' }
      if (mode === 'refuses') return { reason: 'refused', status: 'failed' }
      if (mode === 'drops') return { status: 'lost' }
      /* Google's 409 for an id it holds, deleted or not. */
      if (entries.has(event.id)) return { status: 'lost' }
      let stored: StoredEvent = {
        calendarId: FAKE_CALENDAR_ID,
        end: event.end,
        etag: nextEtag(),
        eventId: event.id,
        htmlLink: `/_fake#event-${event.id}`,
        meetLink: event.hasMeet ? `https://meet.vednemesicnik.test/${event.id.slice(0, 10)}` : null,
        start: event.start,
      }
      entries.set(event.id, { asked: event, isDeleted: false, stored })
      if (mode === 'loses') return { status: 'lost' }
      return { event: stored, status: 'created' }
    },

    async read(reference, etag) {
      if (mode === 'unavailable') return { status: 'unavailable' }
      let entry = entries.get(reference.eventId)
      if (entry === undefined) return { status: 'missing' }
      if (entry.isDeleted) return { status: 'deleted' }
      if (etag !== null && etag === entry.stored.etag) return { status: 'unchanged' }
      return { event: entry.stored, status: 'found' }
    },
  }

  return {
    calendar,
    /** Every event inserted, newest last, the deleted ones included. */
    get events(): readonly FakeCalendarEntry[] {
      return [...entries.values()]
    },
    get mode() {
      return mode
    },
    /** Moves event `id` in the calendar by `by`, as an organiser would in Google Calendar. */
    move(id: string, by: Temporal.DurationLike) {
      let entry = entries.get(id)
      if (entry === undefined || entry.isDeleted) return
      entry.stored = {
        ...entry.stored,
        end: entry.stored.end.add(by),
        etag: nextEtag(),
        start: entry.stored.start.add(by),
      }
    },
    /** Forgets event `id` whole, as if its insert never reached Google: the suite's lost request. */
    forget(id: string) {
      entries.delete(id)
    },
    /** Deletes event `id` in the calendar; its id stays taken, as Google keeps it. */
    remove(id: string) {
      let entry = entries.get(id)
      if (entry !== undefined) entry.isDeleted = true
    },
    setMode(next: FakeCalendarMode) {
      mode = next
    },
  }
}

export type FakeCalendar = ReturnType<typeof createFakeCalendar>
