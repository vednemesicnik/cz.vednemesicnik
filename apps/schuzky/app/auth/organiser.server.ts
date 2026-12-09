import { Auth } from 'remix/middleware/auth'
import { createContextKey, type Middleware, type RequestContext } from 'remix/router'
import { Session } from 'remix/session'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import type { OrganiserGroupStore } from '../data/organiser-groups.server.ts'
import { now, parseStamp, stamp } from '../domain/time.ts'

/**
 * Whether a signed-in user may create meetings: a member of any organiser group listed in
 * Settings (`16a`), asked of `SCRIPT__Auth__Group_Membership`.
 *
 * The answer is kept in the session, for ten minutes, or one minute when the service could not
 * say (`security.md` § Domain users). A "don't know" counts as no: nobody creates a meeting on a
 * guess. It is asked at sign-in and then only where a page asks, never in the background.
 */

/** How long an answer the service settled is kept: a removed group loses its members by then. */
export const ORGANISER_ANSWER_TTL = Temporal.Duration.from({ minutes: 10 })

/** How long a "don't know" is kept before the service is asked again. */
export const UNSETTLED_RETRY = Temporal.Duration.from({ minutes: 1 })

export const ORGANISER_SESSION_KEY = 'organiser'

/** The answer the session keeps, for the address it was asked for. */
type StoredOrganiser = { email: string; isOrganiser: boolean; until: string }

export type Organising = {
  /** The membership service, its group names recorded as it answers. */
  check: MembershipCheck
  clock?: () => Temporal.Instant
  groups: OrganiserGroupStore
}

/**
 * Asks whether `email` may create meetings, from the answer the session keeps while it holds,
 * otherwise from the service, every listed group at once. The answer goes into the session.
 */
export async function askOrganiser(
  organising: Organising,
  session: Session,
  email: string,
): Promise<boolean> {
  let at = (organising.clock ?? now)()
  let stored = session.get(ORGANISER_SESSION_KEY) as StoredOrganiser | undefined
  let until = parseStamp(stored?.until)
  if (stored?.email === email && until !== null && Temporal.Instant.compare(at, until) < 0) {
    return stored.isOrganiser
  }

  let groups = await organising.groups.list()
  let answers = await Promise.all(groups.map((group) => organising.check(email, group.email)))
  let isOrganiser = answers.some((answer) => answer.status === 'member')
  let isSettled =
    isOrganiser ||
    answers.every((answer) => answer.status === 'member' || answer.status === 'not-member')

  session.set(ORGANISER_SESSION_KEY, {
    email,
    isOrganiser,
    until: stamp(at.add(isSettled ? ORGANISER_ANSWER_TTL : UNSETTLED_RETRY)),
  } satisfies StoredOrganiser)
  return isOrganiser
}

const OrganisingKey = createContextKey<Organising>()

/** Puts the membership service and the groups where `canOrganise()` reads them. */
export function provideOrganising(organising: Organising): Middleware {
  return (context, next) => {
    context.set(OrganisingKey, organising)
    return next()
  }
}

/** Whether the signed-in user may create meetings; nobody signed in may not. */
export async function canOrganise(context: Pick<RequestContext, 'get'>): Promise<boolean> {
  let state = context.get(Auth)
  let organising = context.get(OrganisingKey)
  let session = context.get(Session)
  if (state?.ok !== true || organising === undefined || session === undefined) return false
  let { email } = state.identity as { email: string }
  return askOrganiser(organising, session, email)
}
