import type { Database } from 'remix/data-table'
import type { Session, SessionStorage } from 'remix/session'
import {
  createSessionCookie as createKitSessionCookie,
  createSignedInUntilCookie as createKitSignedInUntilCookie,
  type SignInCookieOptions,
} from '@vednemesicnik/server-kit/sign-in/cookies.ts'
import { createSqliteSessionStorage } from '@vednemesicnik/server-kit/sign-in/session-storage.server.ts'

import { now } from '../domain/time.ts'
import type { Environment } from '../environment.server.ts'

/**
 * How long a sign-in lasts: seven days from the moment it happened, whatever happens after, as
 * the other apps' (`10a`, `security.md` § Signing in). In hours, because an instant is added to by
 * exact time, never by calendar days.
 */
export const SESSION_LIFETIME = Temporal.Duration.from({ hours: 7 * 24 })

/** Session key holding the signed-in person. Who they are is read from the database every request. */
export const PERSON_SESSION_KEY = 'person'

/** Session key holding when _Odhlásit se_ happened, flashed for the signed-out card. */
export const SIGNED_OUT_AT_SESSION_KEY = 'signedOutAt'

/** What the session holds for a signed-in person. */
export type StoredPerson = { displayName: string; email: string }

/* Every page of the app but the sign-in reads them, so they go under `/`. */
const COOKIES: SignInCookieOptions = {
  lifetime: SESSION_LIFETIME,
  path: '/',
  prefix: 'portal',
}

/** The session cookie, `portal_session`: only the id travels, the contents are a row. */
export function createSessionCookie(environment: Environment) {
  return createKitSessionCookie(environment, COOKIES)
}

/** `portal_signed_in_until`: when this browser's sign-in ends, so an expiry can be told. */
export function createSignedInUntilCookie(environment: Environment) {
  return createKitSignedInUntilCookie(environment, COOKIES)
}

export type { SignedInUntilCookie } from '@vednemesicnik/server-kit/sign-in/cookies.ts'

/** The identity column of a session row: the signed-in person's address. */
export function sessionIdentity(session: Session): string | null {
  let stored = session.get(PERSON_SESSION_KEY) as StoredPerson | undefined
  return typeof stored?.email === 'string' ? stored.email : null
}

/** Portál's sessions as rows of its `sessions` table, seven days from the sign-in. */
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
