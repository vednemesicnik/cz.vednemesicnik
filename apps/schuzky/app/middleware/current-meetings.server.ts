import { Auth } from 'remix/middleware/auth'
import { createContextKey, type Middleware } from 'remix/router'

import type { MeetingStore, MeetingSummary } from '../data/meetings.server.ts'
import { waitingCount } from '../domain/overview.ts'
import { now } from '../domain/time.ts'
import { routes } from '../routes.ts'
import type { SignedInUser } from './auth.server.ts'

/** The signed-in user's current meetings, and how many of them wait on the user. */
export type CurrentMeetings = {
  summaries: readonly MeetingSummary[]
  waiting: number
}

/**
 * The current meetings of the request's signed-in user, read once: the panel draws the number
 * beside _Schůzky_ from it (`Panel.dc.html`), the overview lists them, and no page has to pass
 * either down. `null` for anybody not signed in and on the invitee search.
 */
export const CurrentMeetingsKey = createContextKey<CurrentMeetings | null>(null)

/* The invitee search answers JSON as the organiser types: no panel is drawn. */
const WITHOUT_PANEL = new Set([routes.meetings.directory.href()])

export function loadCurrentMeetings(meetings: MeetingStore): Middleware<{
  key: typeof CurrentMeetingsKey
  property: 'currentMeetings'
  value: CurrentMeetings | null
}> {
  /* Only for a signed-in user on the domain: a guest's pages, the sign-in and the invitee search
     draw no panel. A refused form's POST draws its page again, panel and all. */
  return async (context, next) => {
    let state = context.get(Auth)
    if (state?.ok === true && !WITHOUT_PANEL.has(context.url.pathname)) {
      let email = (state.identity as SignedInUser).email
      let summaries = await meetings.current(email, now())
      context.set(CurrentMeetingsKey, { summaries, waiting: waitingCount(summaries, email) })
    }
    return next()
  }
}
