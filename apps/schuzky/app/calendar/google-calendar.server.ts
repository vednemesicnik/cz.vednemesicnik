import type { AccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import {
  createGoogleCall,
  createLogFailure,
  type GoogleReply,
} from '@vednemesicnik/server-kit/google/google-call.server.ts'
import { recordIn, textIn } from '@vednemesicnik/server-kit/google/google-json.ts'
import type { Calendar, EventReference } from './calendar.server.ts'
import { WRITING_ROLES } from './google-calendars.server.ts'
import {
  EVENT_FIELDS,
  eventChangeBody,
  isCancelled,
  newEventBody,
  STRIP_FIELDS,
  storedEvent,
  strippedBody,
} from './google-event.ts'
import { createGoogleFreeBusy } from './google-free-busy.server.ts'
import type { ListCalendars } from './shared-calendars.server.ts'

const CALENDARS_ENDPOINT = 'https://www.googleapis.com/calendar/v3/calendars'

/** In milliseconds. */
export type GoogleCalendarLimits = {
  /** How long a read may take, with the look at the calendar after a 404: a page waits for it. */
  read: number
  /**
   * How long a write may take. With the token and the look at Meet it stays under `IN_FLIGHT`, and so
   * does the last write of a confirmation that reads an earlier attempt and sends two.
   */
  write: number
}

const LIMITS: GoogleCalendarLimits = { read: 5_000, write: 20_000 }

type Answered = Extract<GoogleReply, { status: 'answered' }>

/**
 * What a look at an event found: its body as Google answered, or what `ReadResult` says of an
 * event that is not there.
 */
type Fetched =
  | { body: unknown; status: 'found' }
  | { status: 'deleted' | 'missing' | 'unavailable' | 'unchanged' }

/** What a write that gave no event came to; what each one makes of the event is its own. */
type WriteFailure = { reason: 'refused' | 'unavailable'; status: 'failed' } | { status: 'lost' }

function isSuccess({ code }: Answered): boolean {
  return code >= 200 && code < 300
}

function eventsUrl(calendarId: string): URL {
  return new URL(`${CALENDARS_ENDPOINT}/${encodeURIComponent(calendarId)}/events`)
}

function eventUrl({ calendarId, eventId }: EventReference): URL {
  return new URL(`${eventsUrl(calendarId).href}/${encodeURIComponent(eventId)}`)
}

/** `url` of a write Google tells every guest of, answering with the fields the app keeps. */
function telling(url: URL): URL {
  url.searchParams.set('sendUpdates', 'all')
  url.searchParams.set('fields', EVENT_FIELDS)
  return url
}

/**
 * Google Calendar as the app's account (`architecture.md` § Confirming a date): events in the
 * calendar each call names, and when the members are busy.
 *
 * A failed write is `refused` where trying again may help and `unavailable` where somebody has to
 * mend the account or the sharing; both mean that nothing was written. `lost` is all the app cannot
 * tell, a 5xx included.
 */
export function createGoogleCalendar({
  account,
  limits = LIMITS,
  listCalendars,
  reportError,
}: {
  account: AccountToken
  limits?: GoogleCalendarLimits
  /** Says whether a calendar that refused an event with a Meet link allows Meet. */
  listCalendars: ListCalendars
  reportError: ReportError
}): Calendar {
  let logFailure = createLogFailure('calendar', reportError)
  let call = createGoogleCall({ account, logFailure })

  /** Logs an answer that is no success; a fault of the app's own goes into the reports. */
  function logAnswer(what: string, { code, isBusy, isOwnFault, reason }: Answered): void {
    let detail = reason === null ? '' : ` ${reason}`
    logFailure(
      `Google answered ${what} with HTTP ${code}${detail}`,
      isOwnFault || (code === 400 && !isBusy),
    )
  }

  function outsideContract(what: string): void {
    logFailure(`Google answered ${what} outside its contract`, true)
  }

  function writeFailure(what: string, reply: GoogleReply): WriteFailure {
    switch (reply.status) {
      case 'no-account':
        return { reason: 'unavailable', status: 'failed' }
      case 'not-sent':
        return { reason: 'refused', status: 'failed' }
      case 'no-answer':
        return { status: 'lost' }
      case 'answered': {
        logAnswer(what, reply)
        let { code, isBusy, isOwnFault } = reply
        if (code >= 500) return { status: 'lost' }
        /* A 404 as well: the calendar is gone or no longer shared, or it never had the event. */
        let isOutOfReach = isOwnFault || code === 404 || (code === 403 && !isBusy)
        return { reason: isOutOfReach ? 'unavailable' : 'refused', status: 'failed' }
      }
    }
  }

  /** Whether Google says that the calendar does not allow Meet; not knowing is no. */
  async function hasNoMeet(calendarId: string): Promise<boolean> {
    let listed = await listCalendars()
    if (listed.status !== 'ok') return false
    return listed.calendars.some(({ hasMeet, id }) => id === calendarId && !hasMeet)
  }

  /**
   * Whether the app still sees the calendar's events. Google answers an event it never had and a
   * calendar it does not show the app with the same 404. It asks for the account's right alone, no
   * event; a right to free/busy only shows none.
   */
  async function reaches(calendarId: string, signal: AbortSignal): Promise<boolean> {
    let url = eventsUrl(calendarId)
    url.searchParams.set('maxResults', '1')
    url.searchParams.set('fields', 'accessRole')
    let what = 'whether the calendar is there'
    let reply = await call(what, { signal, url })
    if (reply.status !== 'answered') return false
    if (!isSuccess(reply)) {
      logAnswer(what, reply)
      return false
    }
    let right = textIn(recordIn(reply.body)['accessRole'])
    return right !== null && (right === 'reader' || WRITING_ROLES.has(right))
  }

  /** `events.get` of `fields`, with `If-None-Match: etag` when one is given. */
  async function fetchEvent(
    reference: EventReference,
    fields: string,
    etag: string | null,
  ): Promise<Fetched> {
    let signal = AbortSignal.timeout(limits.read)
    let url = eventUrl(reference)
    url.searchParams.set('fields', fields)
    let what = 'an event'
    let reply = await call(what, {
      headers: etag === null ? {} : { 'If-None-Match': etag },
      signal,
      url,
    })
    if (reply.status !== 'answered') return { status: 'unavailable' }
    if (reply.code === 304) return { status: 'unchanged' }
    if (reply.code === 410) return { status: 'deleted' }
    if (reply.code === 404) {
      let isThere = await reaches(reference.calendarId, signal)
      return { status: isThere ? 'missing' : 'unavailable' }
    }
    if (!isSuccess(reply)) {
      logAnswer(what, reply)
      return { status: 'unavailable' }
    }
    if (isCancelled(reply.body)) return { status: 'deleted' }
    return { body: reply.body, status: 'found' }
  }

  return {
    busy: createGoogleFreeBusy({ call, logFailure }),

    async change(reference, change, etag) {
      let what = 'a change of an event'
      let reply = await call(what, {
        body: eventChangeBody(change),
        headers: { 'If-Match': etag },
        method: 'PATCH',
        signal: AbortSignal.timeout(limits.write),
        url: telling(eventUrl(reference)),
      })
      if (reply.status === 'answered') {
        if (reply.code === 412) return { status: 'conflict' }
        if (reply.code === 410) return { status: 'gone' }
        if (isSuccess(reply)) {
          let event = storedEvent(reply.body, reference.calendarId)
          if (event !== null) return { event, status: 'changed' }
          outsideContract(what)
          return { status: 'lost' }
        }
      }
      return writeFailure(what, reply)
    },

    async delete(reference, { areGuestsTold }) {
      let url = eventUrl(reference)
      url.searchParams.set('sendUpdates', areGuestsTold ? 'all' : 'none')
      let what = 'a delete of an event'
      let reply = await call(what, {
        method: 'DELETE',
        signal: AbortSignal.timeout(limits.write),
        url,
      })
      if (reply.status === 'answered') {
        if (isSuccess(reply)) return { status: 'deleted' }
        if (reply.code === 410) return { status: 'gone' }
      }
      return writeFailure(what, reply)
    },

    async insert(event) {
      let url = telling(eventsUrl(event.calendarId))
      // Without it Google leaves `conferenceData` out of the event and says nothing.
      url.searchParams.set('conferenceDataVersion', '1')
      let what = 'a new event'
      let reply = await call(what, {
        body: newEventBody(event),
        method: 'POST',
        signal: AbortSignal.timeout(limits.write),
        url,
      })
      if (reply.status === 'answered') {
        if (isSuccess(reply)) {
          let stored = storedEvent(reply.body, event.calendarId)
          if (stored !== null) return { event: stored, status: 'created' }
          outsideContract(what)
          return { status: 'lost' }
        }
        if (reply.code === 409) return { status: 'lost' }
        if (reply.code === 400 && event.hasMeet && (await hasNoMeet(event.calendarId))) {
          return { reason: 'no-meet', status: 'failed' }
        }
      }
      return writeFailure(what, reply)
    },

    async read(reference, etag) {
      let fetched = await fetchEvent(reference, EVENT_FIELDS, etag)
      if (fetched.status !== 'found') return fetched
      let event = storedEvent(fetched.body, reference.calendarId)
      if (event !== null) return { event, status: 'found' }
      outsideContract('an event')
      return { status: 'unavailable' }
    },

    async strip(reference, isKept) {
      let fetched = await fetchEvent(reference, STRIP_FIELDS, null)
      if (fetched.status === 'deleted' || fetched.status === 'missing') return { status: 'gone' }
      if (fetched.status !== 'found') return { reason: 'unavailable', status: 'failed' }
      let etag = textIn(recordIn(fetched.body)['etag'])
      if (etag === null) {
        outsideContract('an event')
        return { reason: 'unavailable', status: 'failed' }
      }
      let body = strippedBody(fetched.body, isKept)
      if (body === null) return { status: 'bare' }

      let url = eventUrl(reference)
      url.searchParams.set('sendUpdates', 'none')
      url.searchParams.set('fields', 'etag')
      let what = 'a strip of an event'
      let reply = await call(what, {
        body,
        headers: { 'If-Match': etag },
        method: 'PATCH',
        signal: AbortSignal.timeout(limits.write),
        url,
      })
      if (reply.status === 'answered') {
        if (isSuccess(reply)) return { status: 'stripped' }
        if (reply.code === 412) return { status: 'conflict' }
        if (reply.code === 410) return { status: 'gone' }
      }
      return writeFailure(what, reply)
    },
  }
}
