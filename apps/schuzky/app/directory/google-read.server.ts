import type { AccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

/** What one read of Google's directory came to. */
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

/* A 403 with one of these is about the app, not about what it asked for. */
const OWN_FAULTS = new Set(['ACCESS_TOKEN_SCOPE_INSUFFICIENT', 'SERVICE_DISABLED'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** The machine-readable reason of an error as Google's APIs write it, such as `SERVICE_DISABLED`. */
function reasonOf(body: unknown): string | null {
  let error = isRecord(body) ? body['error'] : null
  let details = isRecord(error) ? error['details'] : null
  if (!Array.isArray(details)) return null
  for (let detail of details) {
    let reason = isRecord(detail) ? detail['reason'] : null
    if (typeof reason === 'string' && /^[A-Z0-9_]{1,63}$/.test(reason)) return reason
  }
  return null
}

/**
 * The directory's way to Google. A failure is logged by its kind alone: the URL carries a group's
 * address, and Google's message may repeat it. One that asks for somebody's hand, such as an API
 * that is not enabled, is reported as well.
 */
export function createGoogleRead({
  account,
  reportError,
}: {
  account: AccountToken
  reportError: ReportError
}): ReadGoogle {
  function failed(what: string, isOurs: boolean): GoogleAnswer {
    console.error(`[directory] ${what}`)
    if (isOurs) reportError(new Error(what), 'directory')
    return { status: 'unavailable' }
  }

  return async (what, url, signal) => {
    // The token has a time of its own, so nobody waits for it once the caller's is up.
    if (signal.aborted) return { status: 'unavailable' }
    let token = await account.token()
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
    if (response.status === 404 || (response.status === 403 && !isOwnFault)) {
      // A reason Google gives may still be about the app, which nobody would learn otherwise.
      if (reason !== null) console.error(`[directory] Google hid ${what}: ${reason}`)
      return { status: 'hidden' }
    }
    let detail = reason === null ? '' : ` ${reason}`
    return failed(
      `Google answered ${what} with HTTP ${response.status}${detail}`,
      isOwnFault || (response.status < 500 && response.status !== 401 && response.status !== 429),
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
