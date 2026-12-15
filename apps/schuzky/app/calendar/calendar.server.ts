/*
 * Google Calendar as Schůzky uses it, as `schuzky.app@`: events in the association's calendar, created, read,
 * changed and deleted (`google-workspace.md` § Calendar events), and when members are busy in
 * their own calendars (§ Free/busy). The app only ever talks to this interface:
 * `createGoogleCalendar()` stands behind it, and the suite and the fake app hand in
 * `createFakeCalendar()`.
 *
 * Nothing here throws: every answer Google can give, a missing one included, is a value the caller
 * has to handle.
 */

/** An event as the app asks for it (`architecture.md` § Confirming a date). */
export type CalendarEvent = {
  /** The emails of every invitee, the organiser and guests included. */
  attendees: readonly string[]
  /** Google's id of the calendar the event goes into. */
  calendarId: string
  description: string
  /** The end on the Prague wall clock. */
  end: Temporal.PlainDateTime
  /** False for a meeting that had an open link, whose invitees may not know each other. */
  guestsCanSeeOtherGuests: boolean
  hasMeet: boolean
  /**
   * The event's id, chosen by the app before the call (base32hex, `newEventId`): Google refuses a
   * second insert under it, which is what makes a retry safe.
   */
  id: string
  place: string
  /** Meet's `createRequest.requestId`, which only keeps the conference from being made twice. */
  requestId: string
  /** The start on the Prague wall clock. */
  start: Temporal.PlainDateTime
  title: string
}

/** An event as Google holds it. */
export type StoredEvent = {
  calendarId: string
  /**
   * The id of the app's last change of the event's texts, carried as a private property; `null`
   * before the first. It is how a change whose answer was lost is known to have landed.
   */
  changeId: string | null
  end: Temporal.PlainDateTime
  /** Changes with every change of the event; a read with it answers `unchanged` until then. */
  etag: string
  eventId: string
  /** The event in Google Calendar. */
  htmlLink: string
  /** `null` while Meet has not made the conference yet, or for an event without Meet. */
  meetLink: string | null
  start: Temporal.PlainDateTime
}

/**
 * What an insert came to: the event, a refusal or no answer at all. `no-meet` refused an event with
 * a Meet link that the calendar does not allow; without the link it would take it. `lost` means Google may or may
 * not have made the event, and so does an id Google already holds (its 409): the caller reads the
 * id before it tries again.
 */
export type InsertResult =
  | { event: StoredEvent; status: 'created' }
  | { reason: 'no-meet' | 'refused' | 'unavailable'; status: 'failed' }
  | { status: 'lost' }

/**
 * Which event to read, change or delete: the one under the id the app chose, in the calendar it was
 * asked for in, whichever is picked now.
 */
export type EventReference = { calendarId: string; eventId: string }

/**
 * What a read found. `missing` is an id Google has never held (the event's 404): an insert may
 * still make it. `deleted` is an event cancelled in the calendar (410 or `status: cancelled`),
 * whose id stays taken. `unchanged` answers a read with the current `etag` (304). Any other
 * failure is `unavailable`, a 404 for the calendar itself included (a lost share, a wrong id), so
 * a calendar the app cannot reach never reads as every event deleted.
 */
export type ReadResult =
  | { event: StoredEvent; status: 'found' }
  | { status: 'deleted' | 'missing' | 'unavailable' | 'unchanged' }

/** Another time of an event, on the Prague wall clock; its guests, Meet link and texts stay. */
export type EventTimeChange = { end: Temporal.PlainDateTime; start: Temporal.PlainDateTime }

/** Other texts of an event; whatever is left out stays as the calendar holds it. */
export type EventTextChange = {
  /** Written beside the texts (`StoredEvent`), another one for every change. */
  changeId: string
  description?: string
  /** `''` for no place. */
  place?: string
  title?: string
}

/** What to change of an event: one or the other, never both in one call. */
export type EventChange = EventTextChange | EventTimeChange

/**
 * What a change came to. `conflict` is an event that has changed since the `etag` was read (412):
 * nothing was written, and the caller reads the event before it decides again. `gone` is an event
 * deleted before this call (410); one deleted since that read is a `conflict` too. A 404 is `unavailable`, as for a delete. `lost` means the change
 * may or may not have been made, or may still be; sent again with the same `etag`, only one of the
 * two can land.
 */
export type ChangeResult =
  | { event: StoredEvent; status: 'changed' }
  | { reason: 'refused' | 'unavailable'; status: 'failed' }
  | { status: 'conflict' | 'gone' | 'lost' }

/**
 * What a delete came to. `gone` is an event deleted before this call (410), of which Google tells
 * nobody again. A 404 is `unavailable` like any other failure to write: an app that lost the
 * calendar gets it for an event that is still there. `lost` means the event may or may not be gone.
 */
export type DeleteResult =
  | { reason: 'refused' | 'unavailable'; status: 'failed' }
  | { status: 'deleted' | 'gone' | 'lost' }

/**
 * What stripping an event came to. `bare` is an event with nothing left to take off, to which
 * nothing was sent. `gone` is an event deleted, or one the calendar answers without. `conflict` is
 * an event changed between the read and the patch (412): nothing was written. `lost` means the
 * patch may or may not have been made; the next strip reads which.
 */
export type StripResult =
  | { reason: 'refused' | 'unavailable'; status: 'failed' }
  | { status: 'bare' | 'conflict' | 'gone' | 'lost' | 'stripped' }

/** A stretch of time somebody is busy in: `end` is the first moment they are free again. */
export type BusyTime = { end: Temporal.Instant; start: Temporal.Instant }

/** Google answers for at most this many calendars in one free/busy call. */
export const MAX_BUSY_ADDRESSES = 50

export type BusyQuery = {
  /** At most `MAX_BUSY_ADDRESSES`, and only addresses on the domain. */
  addresses: readonly string[]
  from: Temporal.Instant
  /** Aborted once nobody waits for the answer any more. */
  signal: AbortSignal
  to: Temporal.Instant
}

/**
 * What one calendar said. `unknown` does not share when its owner is busy; `silent` could not be read
 * this time, and may be later.
 */
export type CalendarBusy = readonly BusyTime[] | 'silent' | 'unknown'

/**
 * When people are busy, with no title, place or guests of what they have. An address missing from
 * `calendars` is unknown, never free.
 */
export type BusyResult =
  | { calendars: ReadonlyMap<string, CalendarBusy>; status: 'ok' }
  | { status: 'unavailable' }

export type Calendar = {
  /**
   * `freebusy.query` over the primary calendars of `addresses`, answering for those alone.
   */
  busy(query: BusyQuery): Promise<BusyResult>
  /**
   * `events.patch` with `sendUpdates=all` and `If-Match: etag`: Google tells every guest of the
   * event, and refuses to write over a change the app has not read.
   */
  change(reference: EventReference, change: EventChange, etag: string): Promise<ChangeResult>
  /**
   * `events.delete`, with `sendUpdates=all` when the guests are told, so Google e-mails every guest
   * of the event, and `sendUpdates=none` when they are not.
   */
  delete(reference: EventReference, options: { areGuestsTold: boolean }): Promise<DeleteResult>
  /** `events.insert` with `sendUpdates=all` and, for Meet, `conferenceDataVersion=1`. */
  insert(event: CalendarEvent): Promise<InsertResult>
  /** `events.get`, with `If-None-Match: etag` when one is given. */
  read(reference: EventReference, etag: string | null): Promise<ReadResult>
  /**
   * Keeps the event as the association's record of a past meeting (`architecture.md`
   * § Background jobs): `events.get`, then `events.patch` with `If-Match` and `sendUpdates=none`
   * that takes off every guest `isKept` refuses and the description, telling nobody. A booked room
   * is no guest and stays; the kept guests stay as Google holds them, their answers included.
   */
  strip(reference: EventReference, isKept: (email: string) => boolean): Promise<StripResult>
}
