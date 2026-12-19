import type { Database } from 'remix/data-table'
import type { Session, SessionStorage } from 'remix/session'

import type { Environment } from '../environment.ts'
import {
  createChooseAccountCookie,
  createSessionCookie,
  createSignedInUntilCookie,
  type SignInCookieOptions,
} from './cookies.ts'
import { createSqliteSessionStorage } from './session-storage.server.ts'

/** What an app's sign-in session is named and kept by: the app's policy. */
export type SignInSessionOptions = SignInCookieOptions & {
  /** The session key holding the signed-in person, `{ displayName, email }` or more. */
  identityKey: string
}

/**
 * An app's cookies and session storage, named by its prefix and its identity key: the session
 * cookie, the signed-in-until marker, the rows of its `sessions` table, and the reader of the
 * row's `email` column from the identity.
 */
export function signInSessions({ identityKey, ...cookies }: SignInSessionOptions) {
  function sessionIdentity(session: Session): string | null {
    let stored = session.get(identityKey) as { email?: unknown } | undefined
    return typeof stored?.email === 'string' ? stored.email : null
  }

  return {
    /** `<prefix>_choose_account`: the next sign-in is a chosen one, after a sign-out or an attempt. */
    createChooseAccountCookie: (environment: Environment) =>
      createChooseAccountCookie(environment, cookies),

    /** `<prefix>_session`: only the id travels, the contents are a row. */
    createSessionCookie: (environment: Environment) => createSessionCookie(environment, cookies),

    /** The app's sessions as rows of its `sessions` table, `lifetime` from the sign-in. */
    createSessionStorage(
      database: Database,
      clock: () => Temporal.Instant = () => Temporal.Now.instant(),
    ): SessionStorage {
      return createSqliteSessionStorage(database, {
        clock,
        identityOf: sessionIdentity,
        lifetime: cookies.lifetime,
      })
    },

    /** `<prefix>_signed_in_until`: when this browser's sign-in ends, so an expiry can be told. */
    createSignedInUntilCookie: (environment: Environment) =>
      createSignedInUntilCookie(environment, cookies),

    /** The identity column of a session row: the signed-in person's address. */
    sessionIdentity,
  }
}
