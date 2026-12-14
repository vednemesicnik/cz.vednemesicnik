import type {
  AccessToken,
  AccountToken,
} from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

/** What one read of Google's APIs came to. */
export type GoogleAnswer =
  | { body: Record<string, unknown>; status: 'ok' }
  /** What was asked for is not there, or Google does not show it to the domain; it says one for both. */
  | { status: 'hidden' }
  /** The app has no connected account to ask with. */
  | { status: 'no-account' }
  /** Anything else that may pass or be mended: no answer, the app's own fault. */
  | { status: 'unavailable' }

/** Reads one address of Google's APIs as the app's account. Whatever Google does is an answer. */
export type ReadGoogle = (what: string, url: URL, signal: AbortSignal) => Promise<GoogleAnswer>

/* A 403 with one of these is about the app, not about what it asked for. Google's older APIs, the
   calendar's among them, name the same two in camel case. */
const OWN_FAULTS = new Set([
  'ACCESS_TOKEN_SCOPE_INSUFFICIENT',
  'SERVICE_DISABLED',
  'accessNotConfigured',
  'insufficientPermissions',
])

/* A 403 with one of these passes by itself: the calendar answers so when asked too often. */
const BUSY = new Set([
  'RATE_LIMIT_EXCEEDED',
  'quotaExceeded',
  'rateLimitExceeded',
  'userRateLimitExceeded',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * The machine-readable reason of an error as Google's APIs write it, such as `SERVICE_DISABLED`
 * in `details`, or as the older ones do, such as `rateLimitExceeded` in `errors`.
 */
function reasonOf(body: unknown): string | null {
  let error = recordIn(recordIn(body)['error'])
  for (let detail of [...recordsIn(error['details']), ...recordsIn(error['errors'])]) {
    let reason = detail['reason']
    if (typeof reason === 'string' && /^\w{1,63}$/.test(reason)) return reason
  }
  return null
}

/** Waits for the token no longer than `signal` lasts; its own request goes on for the next caller. */
async function tokenWithin(
  account: AccountToken,
  signal: AbortSignal,
): Promise<AccessToken | null> {
  let { promise: timeUp, resolve } = Promise.withResolvers<null>()
  let end = () => resolve(null)
  signal.addEventListener('abort', end, { once: true })
  if (signal.aborted) end()
  try {
    return await Promise.race([timeUp, account.token()])
  } finally {
    signal.removeEventListener('abort', end)
  }
}

/**
 * The app's way to what Google's APIs hold. A failure is logged by its kind alone: the URL may
 * carry a group's address, and Google's message may repeat it. One that asks for somebody's hand, such as an API
 * that is not enabled, is reported as well.
 */
export function createGoogleRead({
  account,
  area,
  reportError,
}: {
  account: AccountToken
  /** What is read, for the log's lines and the error reports: `calendar` or `directory`. */
  area: string
  reportError: ReportError
}): ReadGoogle {
  function failed(what: string, isOurs: boolean): GoogleAnswer {
    console.error(`[${area}] ${what}`)
    if (isOurs) reportError(new Error(what), area)
    return { status: 'unavailable' }
  }

  return async (what, url, signal) => {
    if (signal.aborted) return { status: 'unavailable' }
    let token = await tokenWithin(account, signal)
    if (token === null) return failed(`Google gave no token in time for ${what}`, false)
    // The token's own log line, or the account's state in Settings, says why there is none.
    if (!token.ok) return { status: token.reason === 'unavailable' ? 'unavailable' : 'no-account' }

    let response: Response
    let text: string
    try {
      response = await account.fetch(url, {
        headers: { Authorization: `Bearer ${token.accessToken}` },
        redirect: 'error',
        signal,
      })
      text = await response.text()
    } catch {
      return failed(`Google did not answer ${what}`, false)
    }

    let body: unknown = null
    try {
      body = JSON.parse(text)
    } catch {
      /* Not JSON is outside the API's contract, as a body that is no object is. */
    }
    if (response.ok) {
      if (isRecord(body)) return { body, status: 'ok' }
      return failed(`Google answered ${what} outside its contract`, true)
    }

    let reason = reasonOf(body)
    let isOwnFault = reason !== null && OWN_FAULTS.has(reason)
    let isBusy = response.status === 429 || (reason !== null && BUSY.has(reason))
    if (response.status === 404 || (response.status === 403 && !isOwnFault && !isBusy)) {
      // A reason Google gives may still be about the app, which nobody would learn otherwise.
      if (reason !== null) console.error(`[${area}] Google hid ${what}: ${reason}`)
      return { status: 'hidden' }
    }
    let detail = reason === null ? '' : ` ${reason}`
    return failed(
      `Google answered ${what} with HTTP ${response.status}${detail}`,
      isOwnFault || (response.status < 500 && response.status !== 401 && !isBusy),
    )
  }
}

/** The records of a list in an answer; anything else in it is left out. */
export function recordsIn(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : []
}

/** A field that should be a record, or an empty one. */
export function recordIn(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

/** A field that should be a text with something in it, or `null`. */
export function textIn(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}
