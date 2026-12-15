import type { AssociationCalendar } from '../data/association-calendar.server.ts'
import { pragueInstant } from '../domain/time.ts'
import {
  type BusyQuery,
  type Calendar,
  type CalendarEvent,
  type EventChange,
  type EventReference,
  MAX_BUSY_ADDRESSES,
  type StoredEvent,
} from './calendar.server.ts'

/**
 * How the fake calendar answers an insert, a change, a strip or a delete, switched on `/_fake`: it does what it is
 * asked, refuses it, does it and loses the answer (`loses`), loses the request before anything is
 * done (`drops`), or cannot be reached at all. A read and free/busy answer in every mode but
 * `unavailable`.
 */
export type FakeCalendarMode = 'answers' | 'drops' | 'loses' | 'refuses' | 'unavailable'

type EventTexts = Pick<CalendarEvent, 'description' | 'place' | 'title'>

/** One event the fake holds: what the app asked for, and the event as it stands now. */
export type FakeCalendarEntry = {
  asked: CalendarEvent
  /** The guests as they stand now. */
  attendees: string[]
  /** How many changes the app made, of each of which Google tells the guests once. */
  changes: number
  isDeleted: boolean
  /**
   * Whether the app's delete had Google tell the guests; `null` while the app has not deleted the
   * event.
   */
  isDeleteTold: boolean | null
  /** Whether the retention took guests or the description off it, which tells nobody. */
  isStripped: boolean
  stored: StoredEvent
  /** The texts as they stand now; the app reads back only the description, to strip it. */
  texts: EventTexts
}

/** What somebody has in their own calendar, on the Prague wall clock. */
export type FakeBusyTime = { end: Temporal.PlainDateTime; start: Temporal.PlainDateTime }

/** Waits `milliseconds`, or until `signal` gives the wait up. */
function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (milliseconds === 0) return Promise.resolve()
  return new Promise((resolve) => {
    let timer = setTimeout(resolve, milliseconds).unref()
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      resolve()
    })
  })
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

/** The calendar the suite and the fake app confirm into before an administrator picks one. */
export const FAKE_CALENDAR_ID = 'schuzky-spolku@group.calendar.vednemesicnik.test'

export const FAKE_CALENDAR: AssociationCalendar = {
  hasMeet: true,
  id: FAKE_CALENDAR_ID,
  name: 'Schůzky spolku',
}

/** `FAKE_CALENDAR` as the picked one, for a suite without Settings. */
export const FAKE_PICK = {
  find: async (): Promise<AssociationCalendar | null> => FAKE_CALENDAR,
  recordWithoutMeet: async () => {},
}

function meetLinkOf(eventId: string): string {
  return `https://meet.vednemesicnik.test/${eventId.slice(0, 10)}`
}

/** What the app's account may do in a calendar; `null` for one it does not see. */
export type FakeAccess = { canWrite: boolean; hasMeet: boolean } | null

/**
 * The calendar for the suite and the fake app: every event inserted, newest last, a switch for
 * how inserts, changes, strips and deletes are answered, and what a manager of the calendar can do in Google
 * Calendar by hand: move an event, rewrite it or delete it. Everybody shares an empty calendar of
 * their own until told otherwise.
 *
 * @param accessTo What the account may do in a calendar, asked at every call; everything without it.
 */
export function createFakeCalendar({
  accessTo = () => ({ canWrite: true, hasMeet: true }),
}: { accessTo?: (calendarId: string) => FakeAccess } = {}) {
  let mode: FakeCalendarMode = 'answers'
  let isConflictNext = false
  let entries = new Map<string, FakeCalendarEntry>()
  let isMeetLate = false
  let version = 0
  let busyTimes = new Map<string, FakeBusyTime[]>()
  let unshared = new Set<string>()
  let busyDelay = 0
  let busyCalls: Omit<BusyQuery, 'signal'>[] = []

  let nextEtag = () => `"${++version}"`

  let canWrite = (calendarId: string) =>
    mode !== 'unavailable' && accessTo(calendarId)?.canWrite === true

  /** The event `reference` names, unless it is in another calendar. */
  function entryAt({ calendarId, eventId }: EventReference): FakeCalendarEntry | undefined {
    let entry = entries.get(eventId)
    return entry?.stored.calendarId === calendarId ? entry : undefined
  }

  let calendar: Calendar = {
    async busy({ addresses, from, signal, to }) {
      busyCalls.push({ addresses: [...addresses], from, to })
      await wait(busyDelay, signal)
      if (mode === 'unavailable' || signal.aborted) return { status: 'unavailable' }
      /* Google refuses the whole query. */
      if (addresses.length > MAX_BUSY_ADDRESSES) return { status: 'unavailable' }
      return {
        calendars: new Map(
          addresses.map((address) => [
            address,
            unshared.has(address)
              ? 'unknown'
              : (busyTimes.get(address) ?? [])
                  .map(({ end, start }) => ({
                    end: pragueInstant(end),
                    start: pragueInstant(start),
                  }))
                  .filter(
                    ({ end, start }) =>
                      Temporal.Instant.compare(start, to) < 0 &&
                      Temporal.Instant.compare(end, from) > 0,
                  ),
          ]),
        ),
        status: 'ok',
      }
    },

    async change(reference, change, etag) {
      if (!canWrite(reference.calendarId)) return { reason: 'unavailable', status: 'failed' }
      if (mode === 'refuses') return { reason: 'refused', status: 'failed' }
      if (mode === 'drops') return { status: 'lost' }
      let entry = entryAt(reference)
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
      /* Of a deleted event too. */
      return { status: 'conflict' }
    },

    async delete(reference, { areGuestsTold }) {
      if (!canWrite(reference.calendarId)) return { reason: 'unavailable', status: 'failed' }
      if (mode === 'refuses') return { reason: 'refused', status: 'failed' }
      if (mode === 'drops') return { status: 'lost' }
      let entry = entryAt(reference)
      /* Google's 404. */
      if (entry === undefined) return { reason: 'unavailable', status: 'failed' }
      let wasDeleted = entry.isDeleted
      if (!wasDeleted) entry.isDeleteTold = areGuestsTold
      entry.isDeleted = true
      if (mode === 'loses') return { status: 'lost' }
      return { status: wasDeleted ? 'gone' : 'deleted' }
    },

    async insert(event) {
      if (!canWrite(event.calendarId)) return { reason: 'unavailable', status: 'failed' }
      if (mode === 'refuses') return { reason: 'refused', status: 'failed' }
      if (mode === 'drops') return { status: 'lost' }
      if (event.hasMeet && !accessTo(event.calendarId)?.hasMeet) {
        return mode === 'loses' ? { status: 'lost' } : { reason: 'no-meet', status: 'failed' }
      }
      /* Google's 409 for an id it holds, deleted or not. */
      if (entries.has(event.id)) return { status: 'lost' }
      let stored: StoredEvent = {
        calendarId: event.calendarId,
        changeId: null,
        end: event.end,
        etag: nextEtag(),
        eventId: event.id,
        htmlLink: `/_fake#event-${event.id}`,
        meetLink: event.hasMeet && !isMeetLate ? meetLinkOf(event.id) : null,
        start: event.start,
      }
      let { description, place, title } = event
      entries.set(event.id, {
        asked: event,
        attendees: [...event.attendees],
        changes: 0,
        isDeleted: false,
        isDeleteTold: null,
        isStripped: false,
        stored,
        texts: { description, place, title },
      })
      if (mode === 'loses') return { status: 'lost' }
      return { event: stored, status: 'created' }
    },

    async read(reference, etag) {
      if (mode === 'unavailable' || accessTo(reference.calendarId) === null) {
        return { status: 'unavailable' }
      }
      let entry = entryAt(reference)
      if (entry === undefined) return { status: 'missing' }
      if (entry.isDeleted) return { status: 'deleted' }
      if (etag !== null && etag === entry.stored.etag) return { status: 'unchanged' }
      return { event: entry.stored, status: 'found' }
    },

    async strip(reference, isKept) {
      if (mode === 'unavailable' || accessTo(reference.calendarId) === null) {
        return { reason: 'unavailable', status: 'failed' }
      }
      let entry = entryAt(reference)
      if (entry === undefined || entry.isDeleted) return { status: 'gone' }
      let kept = entry.attendees.filter(isKept)
      if (kept.length === entry.attendees.length && entry.texts.description === '') {
        return { status: 'bare' }
      }
      if (!canWrite(reference.calendarId)) return { reason: 'unavailable', status: 'failed' }
      if (mode === 'refuses') return { reason: 'refused', status: 'failed' }
      if (mode === 'drops') return { status: 'lost' }
      /* A manager changed the event between the read and the patch. */
      if (isConflictNext) {
        isConflictNext = false
        return { status: 'conflict' }
      }
      entry.attendees = kept
      entry.texts = { ...entry.texts, description: '' }
      entry.isStripped = true
      entry.stored = { ...entry.stored, etag: nextEtag() }
      if (mode === 'loses') return { status: 'lost' }
      return { status: 'stripped' }
    },
  }

  return {
    /** Puts something into the calendar of `address`. */
    addBusy(address: string, time: FakeBusyTime) {
      busyTimes.set(address, [...(busyTimes.get(address) ?? []), time])
    },
    /** Every free/busy call made, oldest first. */
    get busyCalls(): readonly Omit<BusyQuery, 'signal'>[] {
      return busyCalls
    },
    forgetBusyCalls() {
      busyCalls = []
    },
    /** How long a free/busy call takes, in milliseconds. */
    get busyDelay() {
      return busyDelay
    },
    /** What everybody has in their calendars, by address. */
    get busyTimes(): ReadonlyMap<string, readonly FakeBusyTime[]> {
      return busyTimes
    },
    calendar,
    /** Empties every personal calendar and shares them all again. */
    clearBusy() {
      busyTimes.clear()
      unshared.clear()
    },
    /** Every event inserted, newest last, the deleted ones included. */
    get events(): readonly FakeCalendarEntry[] {
      return [...entries.values()]
    },
    /** Has Meet make the conference of event `id`, and leaves the `etag`: the worst Google could do. */
    makeMeet(id: string) {
      let entry = entries.get(id)
      if (entry !== undefined) entry.stored = { ...entry.stored, meetLink: meetLinkOf(id) }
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
    /** Has the next strip find the event changed since its read (Google's 412). */
    conflictNext() {
      isConflictNext = true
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
    setBusyDelay(milliseconds: number) {
      busyDelay = milliseconds
    },
    /** Whether `address` shares when they are busy. */
    share(address: string, isShared: boolean) {
      if (isShared) unshared.delete(address)
      else unshared.add(address)
    },
    /** Whether a new event waits for its Meet link until `makeMeet`. */
    setMeetLate(next: boolean) {
      isMeetLate = next
    },
    setMode(next: FakeCalendarMode) {
      mode = next
    },
    /** Who does not share when they are busy. */
    get unshared(): ReadonlySet<string> {
      return unshared
    },
  }
}

export type FakeCalendar = ReturnType<typeof createFakeCalendar>
