import { signInSessions } from '@vednemesicnik/server-kit/sign-in/sessions.server.ts'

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

/*
 * `portal_session`, `portal_signed_in_until` and `portal_choose_account`, sent under `/`, since
 * every page of the app but the sign-in reads them; the rows of Portál's `sessions` table, seven
 * days from the sign-in.
 */
export const {
  createChooseAccountCookie,
  createSessionCookie,
  createSessionStorage,
  createSignedInUntilCookie,
  sessionIdentity,
} = signInSessions({
  identityKey: PERSON_SESSION_KEY,
  lifetime: SESSION_LIFETIME,
  path: '/',
  prefix: 'portal',
})

export type {
  ChooseAccountCookie,
  SignedInUntilCookie,
} from '@vednemesicnik/server-kit/sign-in/cookies.ts'
