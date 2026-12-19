import { createGoogleAuthProvider } from 'remix/auth'

import { logLine } from '../log-line.ts'
import type { GoogleCredentials } from './environment.ts'

/** The OAuth client, where the app is reached and the path Google sends the browser back to. */
export type GoogleSignIn = {
  callbackPath: string
  credentials: GoogleCredentials | null
  origin: string
}

export type GoogleProvider = ReturnType<typeof createGoogleAuthProvider>

/**
 * How Google is asked: `select_account` shows its account chooser, `none` answers without a
 * click or with an error that says the person has to choose.
 */
export type GooglePrompt = 'none' | 'select_account'

/**
 * The Google OAuth client for a Workspace domain, built on first use for each domain and prompt,
 * or `null` outside production when no client is configured; then every attempt is refused.
 */
export function createGoogleProvider({ callbackPath, credentials, origin }: GoogleSignIn) {
  let cached = new Map<string, GoogleProvider>()

  return (domain: string, prompt: GooglePrompt = 'select_account'): GoogleProvider | null => {
    if (credentials === null) return null

    let key = `${prompt} ${domain}`
    let provider = cached.get(key)
    if (provider === undefined) {
      provider = createGoogleAuthProvider({
        authorizationParams: {
          /* A hint to Google, not a check: a personal account can still come back, which is why
             the app looks at the domain of the profile again. */
          hd: domain,
          prompt,
        },
        clientId: credentials.clientId,
        clientSecret: credentials.clientSecret,
        redirectUri: new URL(callbackPath, origin),
      })
      cached.set(key, provider)
    }

    return provider
  }
}

/** What Google vouched for, read off the verified ID token. */
export type GoogleProfile = {
  email: string
  emailVerified: boolean
  /** The Workspace domain of the account, or `null` for a personal one. */
  hostedDomain: string | null
  name: string | null
}

/** The claims an app reads off the verified ID token. */
export function googleProfile(claims: Record<string, unknown>): GoogleProfile {
  return {
    email: typeof claims.email === 'string' ? claims.email : '',
    emailVerified: claims.email_verified === true,
    hostedDomain: typeof claims.hd === 'string' ? claims.hd : null,
    name: typeof claims.name === 'string' && claims.name !== '' ? claims.name : null,
  }
}

/**
 * Why a return from Google did not finish, as one bounded line for the log: a cancelled
 * consent, an expired or replayed transaction, Google being down, or a misconfigured client,
 * which only this line would ever tell. The message alone: the error object can carry the token
 * exchange, and the text can come from whoever called the callback.
 */
export function failedFinishLine(error: unknown): string {
  let message = error instanceof Error ? error.message : 'unknown error'
  return logLine(message)
}
