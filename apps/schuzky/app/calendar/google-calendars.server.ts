import type { AccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { mailboxAddress } from '../domain/app-accounts.ts'
import { isOnDomainOf } from '../domain/public/invitees.ts'
import { recordIn, recordsIn, textIn } from '@vednemesicnik/server-kit/google/google-json.ts'
import { createGoogleRead } from '../google/google-read.server.ts'
import type { ListCalendars, SharedCalendar } from './shared-calendars.server.ts'

const LIST_ENDPOINT = 'https://www.googleapis.com/calendar/v3/users/me/calendarList'

/** How long the whole list may take, however many pages it has (`16i`). */
const LIST_TIMEOUT_MS = 10_000

/** The rights that let the account change events. */
export const WRITING_ROLES = new Set(['owner', 'writer', 'writerWithoutPrivateAccess'])

/**
 * A calendar of the list, or `null` for one that belongs to somebody on the domain: its id is
 * their address, the account's own included. The association's calendar is never a member's, whatever
 * they share. The one let through is the own calendar of the app's mailbox: Google announces an
 * event from the address of the calendar's owner.
 */
function readCalendar(record: Record<string, unknown>, domain: string): SharedCalendar | null {
  let id = textIn(record['id'])
  if (id === null || record['primary'] === true || record['deleted'] === true) return null
  let address = id.toLowerCase()
  if (isOnDomainOf(address, domain) && address !== mailboxAddress(domain)) return null
  let solutions = recordIn(record['conferenceProperties'])['allowedConferenceSolutionTypes']
  return {
    canWrite: WRITING_ROLES.has(textIn(record['accessRole']) ?? ''),
    description: textIn(record['description']),
    hasMeet: Array.isArray(solutions) && solutions.includes('hangoutsMeet'),
    id,
    // Not `summaryOverride`, a name only the account sees.
    name: textIn(record['summary']) ?? id,
  }
}

/**
 * The calendars the app's account sees in Google Calendar (`calendarList.list`), read whole: what it
 * says of one calendar, which the app offers and what stopped working are all told from it.
 */
export function createGoogleCalendars({
  account,
  domain,
  reportError,
  timeoutMs = LIST_TIMEOUT_MS,
}: {
  account: AccountToken
  /** Without the `@`. */
  domain: string
  reportError: ReportError
  timeoutMs?: number
}): ListCalendars {
  let read = createGoogleRead({ account, area: 'calendar', reportError })

  function outsideContract(problem: string): { status: 'unavailable' } {
    console.error(`[calendar] ${problem}`)
    reportError(new Error(problem), 'calendar')
    return { status: 'unavailable' }
  }

  return async () => {
    let signal = AbortSignal.timeout(timeoutMs)
    let calendars: SharedCalendar[] = []
    let page: string | null = null
    do {
      let url = new URL(LIST_ENDPOINT)
      url.searchParams.set('maxResults', '250')
      // One hidden from the account's own view in Google Calendar works all the same.
      url.searchParams.set('showHidden', 'true')
      if (page !== null) url.searchParams.set('pageToken', page)

      let answer = await read('the list of calendars', url, signal)
      if (answer.status === 'hidden') return outsideContract('Google hides the list of calendars')
      if (answer.status !== 'ok') return { status: answer.status }
      let items = answer.body['items']
      // Read as an empty list, it would say that the chosen calendar is gone.
      if (!Array.isArray(items)) return outsideContract('Google listed calendars without items')
      for (let record of recordsIn(items)) {
        let calendar = readCalendar(record, domain)
        if (calendar !== null) calendars.push(calendar)
      }
      page = textIn(answer.body['nextPageToken'])
    } while (page !== null)
    return { calendars, status: 'ok' }
  }
}
