import { TIME_ZONE } from '../domain/public/prague-clock.ts'
import { pragueWallClock } from '../domain/time.ts'
import { recordIn, textIn } from '@vednemesicnik/server-kit/google/google-json.ts'
import type { CalendarEvent, EventChange, StoredEvent } from './calendar.server.ts'

/*
 * An event as the Calendar API writes it (`google-workspace.md` § Calendar events), from what the app
 * asks for and back into what it keeps.
 */

/**
 * The private property that carries the id of the app's last change of the texts. A name has at most
 * 44 characters and a value 1 024, or Google drops or cuts them without a word.
 */
const CHANGE_PROPERTY = 'schuzkyChange'

/** The fields the app keeps of an event; the guests and their answers are read only to strip it. */
export const EVENT_FIELDS =
  'id,status,etag,htmlLink,hangoutLink,start,end,extendedProperties/private'

/** What a strip reads: the guests whole, so the kept ones go back as Google holds them. */
export const STRIP_FIELDS = 'status,etag,description,attendees'

function googleTime(time: Temporal.PlainDateTime): Record<string, string> {
  return { dateTime: time.toString({ smallestUnit: 'second' }), timeZone: TIME_ZONE }
}

const ESCAPES: Readonly<Record<string, string>> = { '<': '&lt;', '>': '&gt;' }

/**
 * A description as it was typed. Google Calendar draws it as HTML, so a tag in it would vanish or
 * take effect; it keeps line breaks, and makes links of addresses, as in plain text. A lone `&`
 * reads as typed there, and a calendar that is not Google's shows an escape as it stands, so only
 * the angle brackets are escaped.
 */
function googleDescription(text: string): string {
  return text.replaceAll(/[<>]/g, (character) => ESCAPES[character]!)
}

/** The body of `events.insert`. */
export function newEventBody(event: CalendarEvent): Record<string, unknown> {
  return {
    attendees: event.attendees.map((email) => ({ email })),
    ...(event.hasMeet
      ? {
          conferenceData: {
            createRequest: {
              conferenceSolutionKey: { type: 'hangoutsMeet' },
              requestId: event.requestId,
            },
          },
        }
      : {}),
    description: googleDescription(event.description),
    end: googleTime(event.end),
    guestsCanSeeOtherGuests: event.guestsCanSeeOtherGuests,
    id: event.id,
    location: event.place,
    start: googleTime(event.start),
    summary: event.title,
  }
}

/** The body of `events.patch`: what it leaves out stays as the calendar holds it. */
export function eventChangeBody(change: EventChange): Record<string, unknown> {
  if ('start' in change) return { end: googleTime(change.end), start: googleTime(change.start) }
  let { changeId, description, place, title } = change
  return {
    extendedProperties: { private: { [CHANGE_PROPERTY]: changeId } },
    ...(description === undefined ? {} : { description: googleDescription(description) }),
    // An empty one clears the place.
    ...(place === undefined ? {} : { location: place }),
    ...(title === undefined ? {} : { summary: title }),
  }
}

/**
 * The body of the `events.patch` that strips the event read as `body`, or `null` when it has no
 * guest to take off and no description. Google replaces the whole list of guests, so a kept one
 * goes back with every field it was read with: without its `responseStatus` the answer could be
 * lost.
 */
export function strippedBody(
  body: unknown,
  isKept: (email: string) => boolean,
): Record<string, unknown> | null {
  let event = recordIn(body)
  let attendees: unknown[] = Array.isArray(event['attendees']) ? event['attendees'] : []
  let kept = attendees.filter((attendee) => {
    let { email, resource } = recordIn(attendee)
    return resource === true || (typeof email === 'string' && isKept(email))
  })
  if (kept.length === attendees.length && textIn(event['description']) === null) return null
  return { attendees: kept, description: '' }
}

/**
 * When an event starts or ends on the Prague wall clock: a manager of the calendar may have set it
 * in another time zone, or made it last whole days, which then start at midnight.
 */
function wallClockOf(value: unknown): Temporal.PlainDateTime | null {
  let { date, dateTime } = recordIn(value)
  try {
    if (typeof dateTime === 'string') return pragueWallClock(Temporal.Instant.from(dateTime))
    if (typeof date === 'string') return Temporal.PlainDate.from(date).toPlainDateTime()
  } catch {
    /* Not a time is outside the API's contract. */
  }
  return null
}

/** An event of Google's, or `null` when it lacks something every event has. */
export function storedEvent(body: unknown, calendarId: string): StoredEvent | null {
  let event = recordIn(body)
  let end = wallClockOf(event['end'])
  let etag = textIn(event['etag'])
  let eventId = textIn(event['id'])
  let htmlLink = textIn(event['htmlLink'])
  let start = wallClockOf(event['start'])
  if (!end || !etag || !eventId || !htmlLink || !start) return null
  let properties = recordIn(recordIn(event['extendedProperties'])['private'])
  return {
    calendarId,
    changeId: textIn(properties[CHANGE_PROPERTY]),
    end,
    etag,
    eventId,
    htmlLink,
    meetLink: textIn(event['hangoutLink']),
    start,
  }
}

/** Whether Google keeps the event only as one deleted in the calendar. */
export function isCancelled(body: unknown): boolean {
  return recordIn(body)['status'] === 'cancelled'
}
