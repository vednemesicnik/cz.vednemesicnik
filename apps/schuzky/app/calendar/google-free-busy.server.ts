import type { CallGoogle, LogFailure } from '@vednemesicnik/server-kit/google/google-call.server.ts'
import {
  isRecord,
  recordIn,
  recordsIn,
  textIn,
} from '@vednemesicnik/server-kit/google/google-json.ts'
import {
  type BusyTime,
  type Calendar,
  type CalendarBusy,
  MAX_BUSY_ADDRESSES,
} from './calendar.server.ts'

const FREE_BUSY_ENDPOINT = new URL('https://www.googleapis.com/calendar/v3/freeBusy')

/* What Google says of a calendar that is not shared with the app, and of an address it does not know. */
const NOT_SHARED = 'notFound'

function busyTimeOf(record: Record<string, unknown>): BusyTime | null {
  let { end, start } = record
  if (typeof end !== 'string' || typeof start !== 'string') return null
  try {
    return { end: Temporal.Instant.from(end), start: Temporal.Instant.from(start) }
  } catch {
    return null
  }
}

/** What the answer says of one calendar; whatever cannot be read is never somebody free. */
function calendarBusyOf(calendar: unknown): CalendarBusy {
  if (!isRecord(calendar)) return 'unknown'
  /* First, since an empty `busy` stands beside them. */
  let reasons = recordsIn(calendar['errors']).map((error) => textIn(error['reason']))
  if (reasons.length > 0) return reasons.includes(NOT_SHARED) ? 'unknown' : 'silent'
  if (!Array.isArray(calendar['busy'])) return 'silent'
  let times = calendar['busy'].map((time) => busyTimeOf(recordIn(time)))
  return times.includes(null) ? 'silent' : times.filter((time) => time !== null)
}

/**
 * `freeBusy.query` as the app's account (`google-workspace.md` § Free/busy). Only the addresses asked
 * for are answered: Google expands the address of a group into its members, whom nobody asked about.
 */
export function createGoogleFreeBusy({
  call,
  logFailure,
}: {
  call: CallGoogle
  logFailure: LogFailure
}): Calendar['busy'] {
  return async ({ addresses, from, signal, to }) => {
    let reply = await call('free/busy', {
      body: {
        // Without it Google answers for 20 calendars and gives the others an error each.
        calendarExpansionMax: MAX_BUSY_ADDRESSES,
        items: addresses.map((id) => ({ id })),
        timeMax: to.toString(),
        timeMin: from.toString(),
      },
      method: 'POST',
      signal,
      url: FREE_BUSY_ENDPOINT,
    })
    if (reply.status !== 'answered') return { status: 'unavailable' }
    let { body, code, isBusy, reason } = reply
    let answered = recordIn(body)['calendars']
    if (code !== 200 || !isRecord(answered)) {
      let detail = reason === null ? '' : ` ${reason}`
      logFailure(
        `Google answered free/busy with HTTP ${code}${detail}`,
        code < 500 && code !== 401 && !isBusy,
      )
      return { status: 'unavailable' }
    }

    // Google writes every address in lower case.
    let calendars = new Map(
      addresses.map((address) => [address, calendarBusyOf(answered[address.toLowerCase()])]),
    )
    let silent = [...calendars.values()].filter((said) => said === 'silent').length
    if (silent > 0) logFailure(`Google left free/busy of ${silent} calendars out`, false)
    return { calendars, status: 'ok' }
  }
}
