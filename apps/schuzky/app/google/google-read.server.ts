import type { AccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import {
  createGoogleCall,
  createLogFailure,
} from '@vednemesicnik/server-kit/google/google-call.server.ts'
import { isRecord } from '@vednemesicnik/server-kit/google/google-json.ts'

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

/**
 * The app's way to what Google's APIs hold. A failure that asks for somebody's hand, such as an API
 * that is not enabled, is reported as well as logged.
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
  let logFailure = createLogFailure(area, reportError)
  let call = createGoogleCall({ account, logFailure })

  return async (what, url, signal) => {
    let reply = await call(what, { signal, url })
    if (reply.status === 'no-account') return { status: 'no-account' }
    if (reply.status !== 'answered') return { status: 'unavailable' }

    let { body, code, isBusy, isOwnFault, reason } = reply
    if (code >= 200 && code < 300) {
      if (isRecord(body)) return { body, status: 'ok' }
      logFailure(`Google answered ${what} outside its contract`, true)
      return { status: 'unavailable' }
    }
    if (code === 404 || (code === 403 && !isOwnFault && !isBusy)) {
      // A reason Google gives may still be about the app, which nobody would learn otherwise.
      if (reason !== null) console.error(`[${area}] Google hid ${what}: ${reason}`)
      return { status: 'hidden' }
    }
    let detail = reason === null ? '' : ` ${reason}`
    logFailure(
      `Google answered ${what} with HTTP ${code}${detail}`,
      isOwnFault || (code < 500 && code !== 401 && !isBusy),
    )
    return { status: 'unavailable' }
  }
}
