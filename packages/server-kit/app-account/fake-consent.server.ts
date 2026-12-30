import { redirect } from 'remix/response/redirect'

import type { AccountConsent, ConsentAnswer } from './consent.server.ts'

/** How the fake consent comes back, switched on `/_fake`. */
export type FakeConsentMode =
  | 'another-account'
  | 'cancelled'
  | 'fails'
  | 'missing-permission'
  | 'right-account'

/** The account `another-account` comes back with. */
export const ANOTHER_ACCOUNT = 'jan.novak@vednemesicnik.test'

export type FakeConsentOptions = {
  /** Where the consent leads straight back to. */
  callbackPath: string
  /** The account `right-account` comes back with. */
  expectedEmail: string
  /** The permission `missing-permission` comes back without. */
  refusedScope: string
  /** The permissions the app asks for. */
  scopes: readonly string[]
}

/**
 * Google for an app's suite and fake as far as the app's account goes: the consent, which leads
 * straight back to the callback, and the token endpoint. It accepts every refresh token it handed
 * out until `revokeTokens()`, so the account connected again works at once.
 */
export function createFakeConsent({
  callbackPath,
  expectedEmail,
  refusedScope,
  scopes,
}: FakeConsentOptions) {
  let mode: FakeConsentMode = 'right-account'
  let accepted = new Set<string>()
  let handedOut = 0

  function answer(): ConsentAnswer {
    if (mode === 'cancelled' || mode === 'fails') {
      let isCancelled = mode === 'cancelled'
      let error = new Error(isCancelled ? 'access_denied' : 'The fake Google failed on purpose')
      return { error, isCancelled, ok: false }
    }
    handedOut += 1
    let refreshToken = `fake-refresh-token-${handedOut}`
    accepted.add(refreshToken)
    return {
      ok: true,
      returned: {
        claims: {
          email: mode === 'another-account' ? ANOTHER_ACCOUNT : expectedEmail,
          email_verified: true,
        },
        refreshToken,
        scopes:
          mode === 'missing-permission' ? scopes.filter((scope) => scope !== refusedScope) : scopes,
      },
    }
  }

  let consent: AccountConsent = {
    finish: async () => answer(),
    start: async () => redirect(callbackPath, 303),
  }

  return {
    consent,
    /** No deployment's client: the fake checks neither. */
    credentials: { clientId: 'fake-client', clientSecret: 'fake-secret' },
    /** The token endpoint. An access token lives no time, so every use of the account asks it. */
    fetch: (async (_input, init) => {
      let token = new URLSearchParams(String(init?.body)).get('refresh_token') ?? ''
      return accepted.has(token)
        ? Response.json({ access_token: 'fake-access-token', expires_in: 0 })
        : Response.json({ error: 'invalid_grant' }, { status: 400 })
    }) satisfies typeof globalThis.fetch,
    get mode() {
      return mode
    },
    /** Google stops accepting every token handed out so far. */
    revokeTokens() {
      accepted.clear()
    },
    setMode(next: FakeConsentMode) {
      mode = next
    },
  }
}

export type FakeConsent = ReturnType<typeof createFakeConsent>

/** What an app takes of the suite's fake consent. */
export type ConsentAnswers = Pick<FakeConsent, 'consent' | 'credentials' | 'fetch'>

/**
 * The fake consent whose account also reaches the fakes of Google's APIs.
 *
 * @param apis The fake that answers each host, as `sheets.googleapis.com`; the token endpoint stays
 *   the consent's.
 */
export function withFakeApis(
  { consent, credentials, fetch }: ConsentAnswers,
  apis: Readonly<Record<string, typeof globalThis.fetch>>,
): ConsentAnswers {
  return {
    consent,
    credentials,
    fetch: async (input, init) => (apis[new URL(String(input)).hostname] ?? fetch)(input, init),
  }
}
