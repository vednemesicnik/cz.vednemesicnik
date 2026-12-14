import { createHash } from 'node:crypto'

import { logLine } from '../log-line.ts'
import type { GoogleCredentials } from '../sign-in/environment.ts'
import type { AccountStore } from './account-store.server.ts'

const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'

const DEFAULT_TIMEOUT_MS = 30_000

/** A kept token is asked for again this long before Google's expiry, so no call carries one that dies on the way. */
const KEEP_MARGIN = { minutes: 5 }

export type AccessToken =
  | { accessToken: string; expiresAt: Temporal.Instant; ok: true }
  | { ok: false; reason: 'disconnected' | 'not-connected' | 'unavailable' }

export type AccountTokenOptions = {
  /** The part of the app the account belongs to: the log line's prefix. */
  area: string
  credentials: GoogleCredentials | null
  /** Every call to the token endpoint and to the APIs. Defaults to the global `fetch`. */
  fetch?: typeof globalThis.fetch
  now?: () => Temporal.Instant
  store: AccountStore
  timeoutMs?: number
}

/**
 * The access token of the app's account, one for the process, and the `fetch` the calls to
 * Google's APIs go through so that a `401` reaches it.
 */
export type AccountToken = {
  /** The API calls' `fetch`: a `401` to the kept token drops it, so the next call refreshes. */
  fetch: typeof globalThis.fetch
  token(): Promise<AccessToken>
}

type Kept = { accessToken: string; expiresAt: Temporal.Instant; grant: string }

/**
 * The one door every call an app makes as its account goes through: a short-lived access token,
 * kept in memory until five minutes before Google's expiry, with concurrent callers sharing one
 * refresh.
 *
 * The stored refresh token is read on every call, and a kept token is used only with the grant
 * it was made from (a digest, so the refresh token itself is not kept): an account marked
 * _Odpojeno_ has none, and connecting it again stores another, so neither needs telling.
 *
 * It is also what turns the account _Odpojeno_: Google answering `invalid_grant` means the token
 * was revoked, expired unused or replaced, and only connecting again mends that. Any other
 * failure — Google down, a timeout — changes nothing and is `unavailable`.
 *
 * Its own request rather than `refreshExternalAuth` from remix/auth, which turns Google's error
 * into the human-readable description and loses the `invalid_grant` this depends on.
 */
export function createAccountToken(options: AccountTokenOptions): AccountToken {
  let fetch = options.fetch ?? globalThis.fetch
  let now = options.now ?? (() => Temporal.Now.instant())
  let kept: Kept | null = null
  let inFlight: { grant: string; result: Promise<AccessToken> } | null = null

  async function refresh(
    credentials: GoogleCredentials,
    refreshToken: string,
    grant: string,
  ): Promise<AccessToken> {
    let result = await exchange({ ...options, credentials, fetch, now }, refreshToken)
    kept = result.ok
      ? { accessToken: result.accessToken, expiresAt: result.expiresAt, grant }
      : null
    return result
  }

  return {
    async fetch(input, init) {
      let response = await fetch(input, init)
      if (response.status === 401 && kept !== null) {
        let authorization = new Headers(init?.headers).get('Authorization')
        if (authorization === `Bearer ${kept.accessToken}`) kept = null
      }
      return response
    },

    async token() {
      let refreshToken = await options.store.refreshToken(now())
      if (refreshToken === null) {
        kept = null
        let state = await options.store.state()
        return {
          ok: false,
          reason: state.status === 'disconnected' ? 'disconnected' : 'not-connected',
        }
      }
      if (options.credentials === null) return { ok: false, reason: 'unavailable' }

      let grant = createHash('sha256').update(refreshToken).digest('hex')
      if (
        kept !== null &&
        kept.grant === grant &&
        Temporal.Instant.compare(now(), kept.expiresAt.subtract(KEEP_MARGIN)) < 0
      ) {
        return { accessToken: kept.accessToken, expiresAt: kept.expiresAt, ok: true }
      }

      if (inFlight === null || inFlight.grant !== grant) {
        let current = { grant, result: refresh(options.credentials, refreshToken, grant) }
        let settle = () => {
          if (inFlight === current) inFlight = null
        }
        current.result.then(settle, settle)
        inFlight = current
      }
      return inFlight.result
    },
  }
}

type ExchangeOptions = {
  area: string
  credentials: GoogleCredentials
  fetch: typeof globalThis.fetch
  now: () => Temporal.Instant
  store: AccountStore
  timeoutMs?: number
}

async function exchange(options: ExchangeOptions, refreshToken: string): Promise<AccessToken> {
  let { now } = options
  let response: Response
  try {
    response = await options.fetch(TOKEN_ENDPOINT, {
      body: new URLSearchParams({
        client_id: options.credentials.clientId,
        client_secret: options.credentials.clientSecret,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
      method: 'POST',
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    })
  } catch (error) {
    logFailure(options.area, error instanceof Error ? error.message : 'unknown error')
    return { ok: false, reason: 'unavailable' }
  }

  let body = await readJson(response)

  if (response.ok && typeof body['access_token'] === 'string') {
    let seconds = typeof body['expires_in'] === 'number' ? body['expires_in'] : 0
    return {
      accessToken: body['access_token'],
      expiresAt: now().add({ seconds }),
      ok: true,
    }
  }

  if (body['error'] === 'invalid_grant') {
    await options.store.markDisconnected(now())
    return { ok: false, reason: 'disconnected' }
  }

  logFailure(
    options.area,
    `HTTP ${response.status} ${typeof body['error'] === 'string' ? body['error'] : ''}`,
  )
  return { ok: false, reason: 'unavailable' }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    let value: unknown = await response.json()
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function logFailure(area: string, message: string): void {
  console.error(`[${area}] the access token was not refreshed: ${logLine(message)}`)
}
