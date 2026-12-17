import { Auth } from 'remix/middleware/auth'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { Session } from 'remix/session'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { GuestCookie } from '../../auth/guest-cookie.server.ts'
import type { GuestLinkStore } from '../../data/guest-links.server.ts'
import type { Meeting } from '../../data/meetings.server.ts'
import { now, stamp } from '../../domain/time.ts'
import { type SignedInUser, signInRedirect } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import type { MeetingAccess } from './meeting-access.tsx'
import type { PageContext } from './page-context.ts'
import { sharedEnded } from './shared-ended.tsx'
import { sharedHeaders } from './shared-headers.ts'
import { ARRIVAL_TOASTS, VOTE_CONFIRMED_SESSION_KEY } from './vote-arrival.ts'

/**
 * A confirmed domain address goes to the meeting signed in as itself (`17f`): at once when this
 * browser is, through the Google sign-in otherwise, which comes back to `/m/{key}` and never
 * sees the token.
 */
async function domainArrival(
  context: PageContext & Parameters<typeof signInRedirect>[0],
  meeting: Meeting,
  email: string,
  /** What came of the vote; `null` when the link was opened before. */
  outcome: keyof typeof ARRIVAL_TOASTS | null,
): Promise<Response> {
  let back = routes.meetings.show.href({ key: meeting.key })
  let auth = context.get(Auth) as { identity?: SignedInUser; ok: boolean } | undefined
  let response: Response
  if (auth?.ok === true && auth.identity?.email === email) {
    if (outcome !== null) flashToast(context, ARRIVAL_TOASTS[outcome])
    response = redirect(back, 303)
  } else {
    if (outcome !== null) {
      ;(context.get(Session) as Session).set(VOTE_CONFIRMED_SESSION_KEY, {
        at: stamp(now()),
        meetingKey: meeting.key,
        outcome,
      })
    }
    response = await signInRedirect(context, back)
  }
  for (let [name, value] of sharedHeaders()) response.headers.set(name, value)
  return response
}

/** A guest's personal link (`10b`), and a visitor's confirmation link opened first (`17f`). */
export function createPersonalLinkAction({
  domain,
  endedLink,
  guestCookie,
  guestLinks,
  meetingAt,
}: {
  /** Without the `@`. */
  domain: string
  endedLink: MeetingAccess['endedLink']
  guestCookie: Pick<GuestCookie, 'serialize'>
  guestLinks: Pick<GuestLinkStore, 'confirm' | 'resolve'>
  meetingAt: MeetingAccess['meetingAt']
}) {
  return createAction(routes.meetings.openLink, {
    async handler(context) {
      let meeting = await meetingAt(context.params.key)
      if (meeting === null) return new Response('Not Found', { status: 404 })
      let at = now()
      /* A confirmation link's first opening records its vote (`17f`); every opening after
         it is an ordinary personal link. */
      let confirmation = await guestLinks.confirm({
        at,
        domain,
        meeting,
        token: context.params.token,
      })
      switch (confirmation.status) {
        case 'dates-gone':
        case 'recorded':
        case 'vote-stands':
          if (confirmation.kind === 'domain') {
            return domainArrival(context, meeting, confirmation.email, confirmation.status)
          }
          flashToast(context, ARRIVAL_TOASTS[confirmation.status])
          break
        case 'domain-again':
          return domainArrival(context, meeting, confirmation.email, null)
        case 'refused':
          return sharedEnded(context, confirmation.ended, meeting.title, true)
        case 'replaced':
          return endedLink(context, { reason: 'revoked' }, meeting.title)
        case 'none':
          break
      }
      let access = await guestLinks.resolve(meeting, context.params.token, at)
      switch (access.status) {
        case 'open': {
          let response = redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          response.headers.set('Cache-Control', 'no-store')
          response.headers.append(
            'Set-Cookie',
            await guestCookie.serialize(meeting.key, context.params.token, access.endsAt, at),
          )
          return response
        }
        case 'revoked':
          return endedLink(context, { reason: 'revoked' }, meeting.title)
        case 'ended':
          return endedLink(context, access.ending, meeting.title)
        case 'unknown': {
          /* `10c`'s choice card is the one that offers a new link, so a wrong link goes
             there, and the token leaves the address all the same. */
          let response = redirect(routes.meetings.show.href({ key: meeting.key }), 303)
          response.headers.set('Cache-Control', 'no-store')
          return response
        }
      }
    },
  })
}
