import type { AccessToken, AccountToken } from '../app-account/access-token.server.ts'
import type { ReportError } from '../report.ts'
import { recordIn, recordsIn } from './google-json.ts'

/** What one call to Google's APIs came to, before anybody decides what it means. */
export type GoogleReply =
  | {
      /** The answer's JSON; `null` for none, as after a delete, or for what is no JSON. */
      body: unknown
      /** The HTTP status. */
      code: number
      /** Asked too often: it passes by itself, and nothing was done. */
      isBusy: boolean
      /** The app's own trouble, such as an API that is not enabled, whatever was asked for. */
      isOwnFault: boolean
      /** Where the next step of the call goes, as an upload's bytes; `null` for none. */
      location: string | null
      /** Google's machine-readable reason of an error. */
      reason: string | null
      status: 'answered'
    }
  /** The app has no connected account to call with. */
  | { status: 'no-account' }
  /** Sent, and no answer came in time: a write may have been done. */
  | { status: 'no-answer' }
  /** No token in time, so nothing was sent. */
  | { status: 'not-sent' }

export type GoogleRequest = {
  /** Sent as JSON, or as it is when it is a file's bytes, whose type the headers then say. */
  body?: unknown
  headers?: Record<string, string>
  method?: 'DELETE' | 'PATCH' | 'POST' | 'PUT'
  signal: AbortSignal
  url: URL
}

/** Calls Google's APIs as the app's account; `what` names the call in the log. It never throws. */
export type CallGoogle = (what: string, request: GoogleRequest) => Promise<GoogleReply>

/** Writes a failure into the log, and into the error reports when it asks for somebody's hand. */
export type LogFailure = (problem: string, isOurs: boolean) => void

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

function parsed(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/**
 * Logs a failure by its kind alone: a URL may carry an address or a calendar's id, and Google's
 * message may repeat it.
 */
export function createLogFailure(area: string, reportError: ReportError): LogFailure {
  return (problem, isOurs) => {
    console.error(`[${area}] ${problem}`)
    if (isOurs) reportError(new Error(problem), area)
  }
}

/** The app's way to Google's APIs. It logs the calls that got no answer; the rest is the caller's. */
export function createGoogleCall({
  account,
  logFailure,
}: {
  account: AccountToken
  logFailure: LogFailure
}): CallGoogle {
  return async (what, { body, headers, method = 'GET', signal, url }) => {
    if (signal.aborted) return { status: 'not-sent' }
    let token = await tokenWithin(account, signal)
    if (token === null) {
      logFailure(`Google gave no token in time for ${what}`, false)
      return { status: 'not-sent' }
    }
    // The token's own log line, or the account's state in Settings, says why there is none.
    if (!token.ok) return { status: token.reason === 'unavailable' ? 'not-sent' : 'no-account' }

    let isJson = body !== undefined && !(body instanceof Uint8Array)
    let response: Response
    let text: string
    try {
      response = await account.fetch(url, {
        body: isJson ? JSON.stringify(body) : (body as BodyInit | undefined),
        headers: {
          Authorization: `Bearer ${token.accessToken}`,
          ...(isJson ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        method,
        redirect: 'error',
        signal,
      })
      text = await response.text()
    } catch {
      logFailure(`Google did not answer ${what}`, false)
      return { status: 'no-answer' }
    }

    let answer = parsed(text)
    let reason = response.ok ? null : reasonOf(answer)
    return {
      body: answer,
      code: response.status,
      isBusy: response.status === 429 || (reason !== null && BUSY.has(reason)),
      isOwnFault: reason !== null && OWN_FAULTS.has(reason),
      location: response.headers.get('Location'),
      reason,
      status: 'answered',
    }
  }
}
