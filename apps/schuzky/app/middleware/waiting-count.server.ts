import { Auth } from 'remix/middleware/auth'
import { createContextKey, type Middleware } from 'remix/router'

import type { MeetingStore } from '../data/meetings.server.ts'
import { waitingCount } from '../domain/overview.ts'
import type { SignedInUser } from './auth.server.ts'

/**
 * How many meetings wait on the signed-in user, for the number beside _Schůzky_ in the panel
 * (`Panel.dc.html`): the overview's _Čeká na vás_. The panel reads it from the request it is
 * drawn in, so no page has to pass it down.
 */
export const WaitingCount = createContextKey<number>(0)

export function loadWaitingCount(meetings: MeetingStore): Middleware<{
  key: typeof WaitingCount
  property: 'waitingCount'
  value: number
}> {
  /* Only for a signed-in user on the domain: a guest's pages and the sign-in draw no panel. */
  return async (context, next) => {
    let state = context.get(Auth)
    if (state?.ok === true) {
      let email = (state.identity as SignedInUser).email
      context.set(WaitingCount, waitingCount(await meetings.current(email), email))
    }
    return next()
  }
}
