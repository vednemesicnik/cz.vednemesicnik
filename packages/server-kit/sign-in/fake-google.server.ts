/**
 * Google's answer for the suite and the fake app, which never reach Google: the claims of the
 * ID token the next return from Google carries, or the error it ends with. With it, the way to
 * Google goes straight to the callback, and everything after the token — the policy, the
 * session, the redirect — runs as it does with Google.
 */
export type FakeGoogle = {
  /** The claims of the next sign-in, or an `Error` for a return that does not finish. */
  answer(): Record<string, unknown> | Error
}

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

/** A fake Google whose next answer is switched with `answerAs()`; it answers `first` until then. */
export function createFakeGoogle(first: FakeAccount | Error) {
  let next: FakeAccount | Error = first
  return {
    answer: () => (next instanceof Error ? next : fakeClaims(next)),
    answerAs(account: FakeAccount | Error) {
      next = account
    },
  } satisfies FakeGoogle & { answerAs(account: FakeAccount | Error): void }
}
