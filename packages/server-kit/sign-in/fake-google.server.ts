import type { QuietGoogleError } from './silent-sign-in.ts'

/**
 * Google's answer for the suite and the fake app, which never reach Google: the claims of the
 * ID token the next return from Google carries, or the error it ends with. With it, the way to
 * Google goes straight to the callback, and everything after the token — the policy, the
 * session, the redirect — runs as it does with Google.
 */
export type FakeGoogle = {
  /** The claims of the next sign-in, or an `Error` for a return that does not finish. */
  answer(): Record<string, unknown> | Error
  /**
   * What a silent attempt (`prompt=none`) comes back with: the claims, Google's code for a
   * person who has to choose, or an `Error` for a return that does not finish.
   */
  silentAnswer(): Record<string, unknown> | QuietGoogleError | Error
}

/**
 * What the browser's Google session answers a silent attempt with: the account of the chosen
 * sign-in, as if it were signed in to Google with it alone, Google's code, or an `Error`.
 */
export type FakeGoogleSession = 'account' | QuietGoogleError | Error

/** What a fake app's controls offer a silent attempt to meet, by the key they send. */
export const FAKE_GOOGLE_SESSIONS: readonly { key: 'account' | QuietGoogleError; label: string }[] =
  [
    { key: 'login_required', label: 'Not signed in to Google (login_required)' },
    { key: 'account', label: 'Signed in to Google with the account above alone' },
    { key: 'account_selection_required', label: 'Several accounts (account_selection_required)' },
    {
      key: 'interaction_required',
      label: 'A step only the person can take (interaction_required)',
    },
    { key: 'consent_required', label: 'Consent needed (consent_required)' },
  ]

/** Who a fake sign-in comes back as. */
export type FakeAccount = {
  email: string
  hostedDomain: string | null
  name: string
}

/** Claims as Google's verified ID token carries them for this account. */
export function fakeClaims(account: FakeAccount): Record<string, unknown> {
  let claims: Record<string, unknown> = {
    email: account.email,
    email_verified: true,
    name: account.name,
  }
  if (account.hostedDomain !== null) claims.hd = account.hostedDomain
  return claims
}

/**
 * A fake Google whose next answer is switched with `answerAs()`; it answers `first` until then.
 * A silent attempt meets no Google session (`login_required`) until `answerSilentlyAs()` says
 * otherwise; with `account` it comes back as whoever `answerAs()` names.
 */
export function createFakeGoogle(first: FakeAccount | Error) {
  let next: FakeAccount | Error = first
  let session: FakeGoogleSession = 'login_required'
  let answer = () => (next instanceof Error ? next : fakeClaims(next))
  return {
    answer,
    answerAs(account: FakeAccount | Error) {
      next = account
    },
    answerSilentlyAs(answer: FakeGoogleSession) {
      session = answer
    },
    /** What a silent attempt meets now, for the fake app's controls. */
    googleSession: () => session,
    silentAnswer: () => (session === 'account' ? answer() : session),
  } satisfies FakeGoogle & {
    answerAs(account: FakeAccount | Error): void
    answerSilentlyAs(answer: FakeGoogleSession): void
    googleSession(): FakeGoogleSession
  }
}
