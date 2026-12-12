import type { Calendar, CalendarEvent, EventChange, StoredEvent } from './calendar.server.ts'

/**
 * How the fake calendar answers an insert, a change or a delete, switched on `/_fake`: it does what it is
 * asked, refuses it, does it and loses the answer (`loses`), loses the request before anything is
 * done (`drops`), or cannot be reached at all. A read answers in every mode but `unavailable`.
 */
export type FakeCalendarMode = 'answers' | 'drops' | 'loses' | 'refuses' | 'unavailable'

type EventTexts = Pick<CalendarEvent, 'description' | 'place' | 'title'>

/** One event the fake holds: what the app asked for, and the event as it stands now. */
export type FakeCalendarEntry = {
  asked: CalendarEvent
  /** How many changes the app made, of each of which Google tells the guests once. */
  changes: number
  isDeleted: boolean
  stored: StoredEvent
  /** The texts as they stand now, which the app never reads back. */
  texts: EventTexts
}

/** Writes `change` into `entry`, and nothing the change leaves out. */
function write(entry: FakeCalendarEntry, change: EventChange) {
  if ('start' in change) {
    entry.stored = { ...entry.stored, end: change.end, start: change.start }
    return
  }
  let { changeId, ...texts } = change
  entry.texts = { ...entry.texts, ...texts }
  entry.stored = { ...entry.stored, changeId }
}

/** The fake's own calendar, as `schuzky.app@` would write into _Schůzky spolku_. */
export const FAKE_CALENDAR_ID = 'schuzky-spolku@group.calendar.vednemesicnik.test'

/**
 * The calendar for the suite and the fake app: every event inserted, newest last, a switch for
 * how inserts, changes and deletes are answered, and what a manager of the calendar can do in Google
 * Calendar by hand: move an event, rewrite it or delete it.
 */
export function createFakeCalendar() {
  let mode: FakeCalendarMode = 'answers'
  let entries = new Map<string, FakeCalendarEntry>()
  let version = 0

  let nextEtag = () => `"${++version}"`

  let calendar: Calendar = {
    async change(reference, change, etag) {
      if (mode === 'unavailable') return { reason: 'unavailable', status: 'failed' }
      if (mode === 'refuses') return { reason: 'refused', status: 'failed' }
      if (mode === 'drops') return { status: 'lost' }
      let entry = entries.get(reference.eventId)
      /* Google's 404. */
      if (entry === undefined) return { reason: 'unavailable', status: 'failed' }
      let isCurrent = !entry.isDeleted && entry.stored.etag === etag
      if (isCurrent) {
        entry.changes += 1
        write(entry, change)
        entry.stored = { ...entry.stored, etag: nextEtag() }
      }
      if (mode === 'loses') return { status: 'lost' }
      if (isCurrent) return { event: entry.stored, status: 'changed' }
      return { status: entry.isDeleted ? 'gone' : 'conflict' }
    },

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
        changeId: null,
        end: event.end,
        etag: nextEtag(),
        eventId: event.id,
        htmlLink: `/_fake#event-${event.id}`,
        meetLink: event.hasMeet ? `https://meet.vednemesicnik.test/${event.id.slice(0, 10)}` : null,
        start: event.start,
      }
      let { description, place, title } = event
      entries.set(event.id, {
        asked: event,
        changes: 0,
        isDeleted: false,
        stored,
        texts: { description, place, title },
      })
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
    /** Moves event `id` in the calendar by `by`, as a manager of it would by hand. */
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
    /** Rewrites texts of event `id` in the calendar by hand; the app's private property stays. */
    rewrite(id: string, texts: Partial<EventTexts>) {
      let entry = entries.get(id)
      if (entry === undefined || entry.isDeleted) return
      entry.texts = { ...entry.texts, ...texts }
      entry.stored = { ...entry.stored, etag: nextEtag() }
    },
    /** An invitee answers the invitation to event `id`: a new `etag`, the same times. */
    answer(id: string) {
      let entry = entries.get(id)
      if (entry !== undefined) entry.stored = { ...entry.stored, etag: nextEtag() }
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
