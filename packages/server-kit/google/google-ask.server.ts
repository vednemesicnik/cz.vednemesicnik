import type { AccountToken } from '../app-account/access-token.server.ts'
import type { ReportError } from '../report.ts'
import { createGoogleCall, createLogFailure, type GoogleRequest } from './google-call.server.ts'

/** Why Google did not do what it was asked. */
export type GoogleFailure =
  /** The app has no connected account to ask with. */
  | { status: 'no-account' }
  /** Nothing was done: Google said no, or the question was never sent. */
  | { status: 'refused' }
  /** Nobody knows whether a write was done. */
  | { status: 'unanswered' }

export type GoogleAnswer<T> = GoogleFailure | { status: 'ok'; value: T }

export type GoogleAsk = {
  /**
   * @param what Names the call in the log, which never carries anything of what is asked for.
   * @param options.accepted The HTTP statuses that are answers too, beside every success.
   */
  ask(
    what: string,
    request: GoogleRequest,
    options?: { accepted?: readonly number[] },
  ): Promise<GoogleAnswer<{ body: unknown; code: number; location: string | null }>>
  /** Logs and reports what somebody has to mend on Drive, and answers with a refusal. */
  refuse(problem: string): GoogleFailure
}

/**
 * The way to Google's files and sheets as the app's account, where an answer is one of four things to
 * act on. It logs every failure.
 *
 * @param area The prefix of the log lines and the reports' area.
 */
export function createGoogleAsk({
  account,
  area,
  reportError,
}: {
  account: AccountToken
  area: string
  reportError: ReportError
}): GoogleAsk {
  let logFailure = createLogFailure(area, reportError)
  let call = createGoogleCall({ account, logFailure })

  return {
    async ask(what, request, { accepted = [] } = {}) {
      let reply = await call(what, request)
      switch (reply.status) {
        case 'no-account':
          return { status: 'no-account' }
        case 'no-answer':
          return { status: 'unanswered' }
        case 'not-sent':
          return { status: 'refused' }
        case 'answered': {
          let { body, code, isBusy, location, reason } = reply
          if ((code >= 200 && code < 300) || accepted.includes(code)) {
            return { status: 'ok', value: { body, code, location } }
          }
          /* A busy Google passes by itself; the file and the account's rights to it do not. */
          let isOurs = code < 500 && code !== 401 && !isBusy
          logFailure(`Google answered ${what} with HTTP ${code} ${reason ?? ''}`.trimEnd(), isOurs)
          return { status: code >= 500 ? 'unanswered' : 'refused' }
        }
      }
    },

    refuse(problem) {
      logFailure(problem, true)
      return { status: 'refused' }
    },
  }
}
