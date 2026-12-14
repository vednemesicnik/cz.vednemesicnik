import { createGoogleAuthProvider } from 'remix/auth'

import type { GoogleCredentials } from '../sign-in/environment.ts'
import type { GoogleProvider } from '../sign-in/google.server.ts'
import type { AccountStore } from './account-store.server.ts'
import { type ConnectionDecision, type ConnectionTerms, decideConnection } from './connection.ts'

export type AccountClient = {
  /** The path Google sends the browser back to, registered with the OAuth client. */
  callbackPath: string
  credentials: GoogleCredentials | null
  /** Where the app is reached. */
  origin: string
  /** What the app works with, beside `openid` and `email`, which say whose account it is. */
  scopes: readonly string[]
}

/**
 * The Google client asking for the app's account, or `null` when no client is configured outside
 * production. Built once per domain and account, the two things it is asked with.
 *
 * The same OAuth client as the sign-in, with its own return address and the app's scopes.
 * `login_hint` makes Google offer the app's account first, because the one it would otherwise
 * offer is the one signed in in the browser, the person's own. `offline` and `consent` make it
 * hand over a refresh token every time, also to an account connected before.
 */
export function createAccountProvider({
  callbackPath,
  credentials,
  origin,
  scopes,
}: AccountClient) {
  let cached: { key: string; provider: GoogleProvider } | undefined

  return (domain: string, expectedEmail: string): GoogleProvider | null => {
    if (credentials === null) return null

    let key = [domain, expectedEmail].join('\n')
    if (cached?.key !== key) {
      cached = {
        key,
        provider: createGoogleAuthProvider({
          authorizationParams: {
            access_type: 'offline',
            hd: domain,
            login_hint: expectedEmail,
            prompt: 'consent',
          },
          clientId: credentials.clientId,
          clientSecret: credentials.clientSecret,
          redirectUri: new URL(callbackPath, origin),
          scopes: ['openid', 'email', ...scopes],
        }),
      }
    }

    return cached.provider
  }
}

/** What a finished return from Google carries, as far as connecting needs it. */
export type ConnectionReturn = {
  /** The claims of the verified ID token. */
  claims: Record<string, unknown>
  refreshToken: string | undefined
  scopes: readonly string[]
}

export type ConnectOptions = ConnectionTerms & {
  at: Temporal.Instant
  /** The address of the person who connects it. */
  by: string
}

/**
 * Stores the account Google sent back, if it is the one the app accepts. A refusal writes
 * nothing: the account stays as it was, connected or not.
 */
export async function connectAccount(
  store: AccountStore,
  { claims, refreshToken = '', scopes }: ConnectionReturn,
  { at, by, ...terms }: ConnectOptions,
): Promise<ConnectionDecision> {
  let decision = decideConnection(
    {
      email: typeof claims.email === 'string' ? claims.email : '',
      hasRefreshToken: refreshToken !== '',
      isEmailVerified: claims.email_verified === true,
      scopes,
    },
    terms,
  )
  if (decision.ok) await store.connect({ at, by, email: terms.expectedEmail, refreshToken })
  return decision
}
