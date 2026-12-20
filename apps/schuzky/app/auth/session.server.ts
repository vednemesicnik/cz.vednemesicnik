import { signInSessions } from '@vednemesicnik/server-kit/sign-in/sessions.server.ts'

/**
 * How long a sign-in lasts: seven days from the moment it happened, whatever happens after, as
 * Publikace's and Žádosti's (`10a`, decided 5 Dec 2026). In hours, because an instant is added to by
 * exact time, never by calendar days.
 */
export const SESSION_LIFETIME = Temporal.Duration.from({ hours: 7 * 24 })

/** Session key holding the signed-in user. Who they are is read from the database every request. */
export const USER_SESSION_KEY = 'user'

/** Session key holding when _Odhlásit se_ happened, flashed for the signed-out card. */
export const SIGNED_OUT_AT_SESSION_KEY = 'signedOutAt'

/** What the session holds for a signed-in user. */
export type StoredUser = { displayName: string; email: string }

/*
 * `schuzky_session`, `schuzky_signed_in_until` and `schuzky_choose_account`, sent under `/`, since
 * every page of the app but the sign-in reads them; the rows of Schůzky's `sessions` table, seven
 * days from the sign-in.
 */
export const {
  createChooseAccountCookie,
  createSessionCookie,
  createSessionStorage,
  createSignedInUntilCookie,
  sessionIdentity,
} = signInSessions({
  identityKey: USER_SESSION_KEY,
  lifetime: SESSION_LIFETIME,
  path: '/',
  prefix: 'schuzky',
})

export type {
  ChooseAccountCookie,
  SignedInUntilCookie,
} from '@vednemesicnik/server-kit/sign-in/cookies.ts'
