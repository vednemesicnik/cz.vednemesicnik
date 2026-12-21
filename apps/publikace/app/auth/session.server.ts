import type { Session } from 'remix/session'
import {
  createChooseAccountCookie as createKitChooseAccountCookie,
  createSessionCookie as createKitSessionCookie,
  createSignedInUntilCookie as createKitSignedInUntilCookie,
} from '@vednemesicnik/server-kit/sign-in/cookies.ts'
import {
  RECHECK_AHEAD,
  SETTLED_TTL,
  UNSETTLED_TTL,
} from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import type { Environment } from './environment.server.ts'

export type {
  ChooseAccountCookie,
  SignedInUntilCookie,
} from '@vednemesicnik/server-kit/sign-in/cookies.ts'

/**
 * How long a sign-in lasts: seven days from the moment it happened, whatever happens after
 * (`03`, rozhodnuto 17. 11. 2026). The store stamps `expires_at` from it and the cookies carry
 * the same span, so the browser and the row agree about when it is over. In hours, because an
 * instant is added to by exact time, never by calendar days.
 */
export const SESSION_LIFETIME = Temporal.Duration.from({ hours: 7 * 24 })

/*
 * The session keeps the whole decision about access, which covers the named editors-in-chief and
 * the proofreaders' address beside the groups. It is trusted for as long as the kit trusts one
 * answer about a group, and asked again ahead by the same rule, whose reasons are in the kit's
 * `sign-in/group-answers.server.ts`. The decision asks the service itself and never reads the
 * kit's kept answers: one already ten minutes old would be trusted here for ten more.
 */

/** How long a decision about access is trusted before the next request asks and waits. */
export const AUTHORIZATION_TTL_MS = SETTLED_TTL.total('milliseconds')

/** How old a decision about access is when a request starts the next one without waiting. */
export const RECHECK_AHEAD_MS = RECHECK_AHEAD.total('milliseconds')

/**
 * How long a sign-in that rested partly on an unanswered service waits before asking again. The
 * role the service could not confirm stays off meanwhile, so nothing is granted on a guess; for an
 * editor-in-chief named in Přístup that is only whether they proofread too.
 */
export const UNSETTLED_RETRY_MS = UNSETTLED_TTL.total('milliseconds')

/** Session key holding the signed-in person. */
export const EDITOR_SESSION_KEY = 'editor'

/**
 * Session key holding the address that was refused with `notlisted`, for the sentence on the
 * sign-in page. In the session rather than in the URL, where it would end up in history and
 * logs; kept until the next successful sign-in, so a reload still shows it.
 */
export const REFUSED_EMAIL_SESSION_KEY = 'refusedEmail'

/** Session key holding when the sign-out happened, for `10b`. Read once. */
export const SIGNED_OUT_AT_SESSION_KEY = 'signedOutAt'

/** What the session holds for a signed-in person. */
export type StoredEditor = {
  /**
   * Epoch milliseconds until which the last answer about access is trusted: ten minutes, or one
   * when that answer rested on a service that did not reply.
   */
  authorizedUntil: number
  /**
   * Epoch milliseconds when that answer came. From `RECHECK_AHEAD_MS` after it until
   * `authorizedUntil`, a request asks again in the background; an answer kept for a minute ends
   * before that window opens. A session without it is never asked ahead.
   */
  decidedAt?: number
  displayName: string
  email: string
  /**
   * The roles that answer gave (`10d`). A session that lacks them is decided again, as if its
   * answer were old.
   */
  isEditor?: boolean
  isProofreader?: boolean
}

/**
 * What the session keeps of a decision that let somebody in, dated `decidedAt`: now, or the moment
 * a re-check in the background asked, so a slow answer is trusted no longer than a quick one.
 */
export function storedPerson(
  decision: {
    displayName: string
    email: string
    isSettled: boolean
    roles: { isEditor: boolean; isProofreader: boolean }
  },
  decidedAt = Date.now(),
): StoredEditor {
  return {
    authorizedUntil: decidedAt + (decision.isSettled ? AUTHORIZATION_TTL_MS : UNSETTLED_RETRY_MS),
    decidedAt,
    displayName: decision.displayName,
    email: decision.email,
    isEditor: decision.roles.isEditor,
    isProofreader: decision.roles.isProofreader,
  }
}

const COOKIES = { lifetime: SESSION_LIFETIME, prefix: 'publikace' }

/** The session cookie, `publikace_session`: only the id travels, the contents are a row. */
export function createSessionCookie(environment: Environment) {
  return createKitSessionCookie(environment, COOKIES)
}

/** When the sign-in in this browser ends, for `10a`'s `expired`. */
export function createSignedInUntilCookie(environment: Environment) {
  return createKitSignedInUntilCookie(environment, COOKIES)
}

/**
 * `publikace_choose_account`: the next sign-in in this browser is a chosen one, after a sign-out
 * or a silent attempt.
 */
export function createChooseAccountCookie(environment: Environment) {
  return createKitChooseAccountCookie(environment, COOKIES)
}

/** The identity column of a session row: the signed-in person's address. */
export function sessionIdentity(session: Session): string | null {
  let editor = session.get(EDITOR_SESSION_KEY) as StoredEditor | undefined
  return typeof editor?.email === 'string' ? editor.email : null
}
