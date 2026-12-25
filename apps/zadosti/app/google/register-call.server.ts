import type { AccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import {
  createGoogleCall,
  createLogFailure,
  type GoogleRequest,
} from '@vednemesicnik/server-kit/google/google-call.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

/** Why Google did not do what it was asked. */
export type RegisterFailure =
  /** The app has no connected account to ask with. */
  | { status: 'no-account' }
  /** Nothing was done: Google said no, or the question was never sent. */
  | { status: 'refused' }
  /** Nobody knows whether a write was done. */
  | { status: 'unanswered' }

export type RegisterAnswer<T> = RegisterFailure | { status: 'ok'; value: T }

export type RegisterCall = {
  /**
   * @param what Names the call in the log, which never carries anything of an application.
   * @param options.accepted The HTTP statuses that are answers too, beside every success.
   */
  ask(
    what: string,
    request: GoogleRequest,
    options?: { accepted?: readonly number[] },
  ): Promise<RegisterAnswer<{ body: unknown; code: number; location: string | null }>>
  /** Logs and reports what somebody has to mend on Drive, and answers with a refusal. */
  refuse(problem: string): RegisterFailure
}

/** The way to the members' sheet and the folder of declarations, as the app's account. */
export function createRegisterCall({
  account,
  reportError,
}: {
  account: AccountToken
  reportError: ReportError
}): RegisterCall {
  let logFailure = createLogFailure('register', reportError)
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
          /* A busy Google passes by itself; the folder, the sheet and the account's rights do not. */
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
