import type { Database } from 'remix/data-table'
import type { Session, SessionStorage } from 'remix/session'
import {
  createSessionCookie as createKitSessionCookie,
  createSignedInUntilCookie as createKitSignedInUntilCookie,
  type SignInCookieOptions,
} from '@vednemesicnik/server-kit/sign-in/cookies.ts'
import { createSqliteSessionStorage } from '@vednemesicnik/server-kit/sign-in/session-storage.server.ts'

import type { Environment } from '../environment.server.ts'
import { now } from '../domain/time.ts'
import { routes } from '../routes.ts'

/**
 * How long a sign-in lasts: seven days from the moment it happened, whatever happens after, as
 * Publikace's (`20a`). In hours, because an instant is added to by exact time, never by
 * calendar days.
 */
export const SESSION_LIFETIME = Temporal.Duration.from({ hours: 7 * 24 })

/** Session key holding the signed-in administrator. */
export const ADMINISTRATOR_SESSION_KEY = 'administrator'

/**
 * Session key holding the address refused with `not-admin`, for the sentence on the sign-in page
 * (`20a`). In the session rather than in the URL, where it would end up in history and logs;
 * kept until the next successful sign-in, so a reload still shows it.
 */
export const REFUSED_EMAIL_SESSION_KEY = 'refusedEmail'

/** Session key holding when _Odhlásit se_ happened, flashed for the sentence on `20u`. */
export const SIGNED_OUT_AT_SESSION_KEY = 'signedOutAt'

/** What the session holds for a signed-in administrator. Who they are is checked every request. */
export type StoredAdministrator = { displayName: string; email: string }

/* Sent under `/admin` only, the one part of the app that reads them. */
const COOKIES: SignInCookieOptions = {
  lifetime: SESSION_LIFETIME,
  path: routes.admin.index.href(),
  prefix: 'ucty',
}

/** The session cookie, `ucty_session`: only the id travels, the contents are a row. */
export function createSessionCookie(environment: Environment) {
  return createKitSessionCookie(environment, COOKIES)
}

/** `ucty_signed_in_until`: when this browser's sign-in ends, so an expiry can be told (`20t`). */
export function createSignedInUntilCookie(environment: Environment) {
  return createKitSignedInUntilCookie(environment, COOKIES)
}

export type { SignedInUntilCookie } from '@vednemesicnik/server-kit/sign-in/cookies.ts'

/** The identity column of a session row: the signed-in administrator's address. */
export function sessionIdentity(session: Session): string | null {
  let stored = session.get(ADMINISTRATOR_SESSION_KEY) as StoredAdministrator | undefined
  return typeof stored?.email === 'string' ? stored.email : null
}

/** Účty's sessions as rows of its `sessions` table, seven days from the sign-in. */
export function createSessionStorage(
  database: Database,
  clock: () => Temporal.Instant = now,
): SessionStorage {
  return createSqliteSessionStorage(database, {
    clock,
    identityOf: sessionIdentity,
    lifetime: SESSION_LIFETIME,
  })
}
