import { signInSessions } from '@vednemesicnik/server-kit/sign-in/sessions.server.ts'

/**
 * How long a sign-in lasts: seven days from the moment it happened, whatever happens after, as
 * the other apps' (`security.md` § Signing in). In hours, because an instant is added to by exact
 * time, never by calendar days.
 */
export const SESSION_LIFETIME = Temporal.Duration.from({ hours: 7 * 24 })

/** Session key holding the signed-in editor. Whether they may be here is asked every request. */
export const EDITOR_SESSION_KEY = 'editor'

/**
 * Session key holding the address the group refused, for the one sentence of the sign-in page
 * that names it.
 */
export const REFUSED_EMAIL_SESSION_KEY = 'refusedEmail'

/** Session key holding when the sign-out happened, flashed for the eyebrow of the signed-out page. */
export const SIGNED_OUT_AT_SESSION_KEY = 'signedOutAt'

/** What the session holds for a signed-in editor. */
export type StoredEditor = { displayName: string; email: string }

/*
 * `fakturace_session`, `fakturace_signed_in_until` and `fakturace_choose_account`, sent under `/`,
 * since every page of the app but the sign-in reads them; the rows of Fakturace's `sessions`
 * table, seven days from the sign-in.
 */
export const {
  createChooseAccountCookie,
  createSessionCookie,
  createSessionStorage,
  createSignedInUntilCookie,
} = signInSessions({
  identityKey: EDITOR_SESSION_KEY,
  lifetime: SESSION_LIFETIME,
  path: '/',
  prefix: 'fakturace',
})

export type {
  ChooseAccountCookie,
  SignedInUntilCookie,
} from '@vednemesicnik/server-kit/sign-in/cookies.ts'
