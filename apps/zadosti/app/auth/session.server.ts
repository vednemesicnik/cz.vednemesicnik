import { signInSessions } from '@vednemesicnik/server-kit/sign-in/sessions.server.ts'

/**
 * How long a sign-in lasts: seven days from the moment it happened, whatever happens after, as
 * Publikace's (`20a`). In hours, because an instant is added to by exact time, never by
 * calendar days.
 */
export const SESSION_LIFETIME = Temporal.Duration.from({ hours: 7 * 24 })

/**
 * Session key holding the signed-in person: the administrator or a member of a kind's group. Its
 * value is the one it had when the administrator alone signed in, so their sessions go on.
 */
export const PERSON_SESSION_KEY = 'administrator'

/**
 * Session key holding the address refused with `not-admin`, for the sentence on the sign-in page
 * (`20a`). In the session rather than in the URL, where it would end up in history and logs;
 * kept until the next successful sign-in, so a reload still shows it.
 */
export const REFUSED_EMAIL_SESSION_KEY = 'refusedEmail'

/** Session key holding when _Odhlásit se_ happened, flashed for the sentence on `20u`. */
export const SIGNED_OUT_AT_SESSION_KEY = 'signedOutAt'

/** What the session holds for a signed-in person. What they may see is checked every request. */
export type StoredPerson = { displayName: string; email: string }

/*
 * `zadosti_session`, `zadosti_signed_in_until` and `zadosti_choose_account`, sent to the whole app,
 * which runs signed in from its root, though the public forms and the API never read them
 * (`sessionless.server.ts`); the rows of Žádosti's `sessions` table, seven days from the sign-in.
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
  prefix: 'zadosti',
})

export type {
  ChooseAccountCookie,
  SignedInUntilCookie,
} from '@vednemesicnik/server-kit/sign-in/cookies.ts'
