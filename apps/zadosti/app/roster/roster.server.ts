import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import { callSigned, type SignedCallOutcome } from '@vednemesicnik/server-kit/signed-call.server.ts'

import type { RosterLookup } from '../domain/roster.ts'
import type { RosterSource } from '../environment.server.ts'
import { type AcceptAnswer, readAcceptAnswer, readLookupAnswer } from './roster-answer.ts'

/*
 * The newsroom's roster in Publikace, which an accepted enrolment is written to
 * (`docs/architecture.md` § The roster). Who it is about travels in the signed body alone: no log
 * line or report carries it, so a failure is named by its kind.
 */

const LOOKUP_PATH = '/api/v1/zadosti/enrolment/lookup'
const ACCEPT_PATH = '/api/v1/zadosti/enrolment/accept'

/** How long an editor waits for the roster before the app says it did not answer. */
export const ROSTER_TIMEOUT_MS = 10_000

/* Far over the roles and any number of namesakes. */
const ANSWER_BYTE_LIMIT = 256 * 1024

/** The enrolment the roster is asked about; the ID is what keeps it from being written twice. */
export type EnrolmentQuestion = { email: string; name: string; requestId: string }

export type AcceptQuestion = EnrolmentQuestion & {
  acceptedBy: { email: string; name: string | null }
  /** Who on the roster is accepted, or `null` for a new person. */
  personId: string | null
  roleIds: readonly string[]
  /** Everybody who matched when the editor chose. */
  seenPersonIds: readonly string[]
}

export type LookupOutcome = { kind: 'answered'; lookup: RosterLookup } | { kind: 'unanswered' }

export type AcceptOutcome =
  | AcceptAnswer
  /** Publikace refused the call, so this one wrote nothing. What an earlier one did is not said. */
  | { kind: 'refused' }
  /** Nobody knows whether it was written: no answer, a server error or an unreadable one. */
  | { kind: 'unanswered' }

/** Neither call throws. */
export type Roster = {
  accept(question: AcceptQuestion): Promise<AcceptOutcome>
  /** Writes nothing. */
  lookUp(question: EnrolmentQuestion): Promise<LookupOutcome>
}

/** A deployment without a roster takes no enrolments, so nothing asks this one. */
export const rosterUnavailable: Roster = {
  accept: async () => ({ kind: 'unanswered' }),
  lookUp: async () => ({ kind: 'unanswered' }),
}

/**
 * Asks Publikace with a call signed by the secret both apps share. A refusal and an answer outside
 * the contract are reported as well as logged, since they do not pass by themselves; silence and
 * a server error are only logged.
 */
export function createRoster({
  fetch: send = fetch,
  now,
  reportError = ignoreErrors,
  source,
  timeoutMs = ROSTER_TIMEOUT_MS,
}: {
  fetch?: typeof fetch
  now: () => Temporal.Instant
  reportError?: ReportError
  source: RosterSource
  timeoutMs?: number
}): Roster {
  function failed(what: string, isOurs: boolean): void {
    console.error(`[roster] ${what}`)
    if (isOurs) reportError(new Error(what), 'roster')
  }

  function call(path: string, payload: unknown): Promise<SignedCallOutcome> {
    return callSigned({
      answerByteLimit: ANSWER_BYTE_LIMIT,
      at: now(),
      fetch: send,
      payload,
      secret: source.secret,
      timeoutMs,
      url: `${source.url}${path}`,
    })
  }

  /** The answer read, or `null` with the failure logged. */
  function readOf<Answer>(
    name: string,
    outcome: SignedCallOutcome,
    read: (body: string) => Answer | null,
  ): Answer | null {
    switch (outcome.kind) {
      case 'unanswered':
        failed(`Publikace did not answer the ${name}`, false)
        return null
      case 'refused':
        failed(`Publikace answered the ${name} with HTTP ${outcome.status}`, outcome.status < 500)
        return null
      case 'answered': {
        let answer = read(outcome.text)
        if (answer !== null) return answer
      }
    }
    failed(`Publikace answered the ${name} outside its contract`, true)
    return null
  }

  return {
    async accept({ acceptedBy, email, name, personId, requestId, roleIds, seenPersonIds }) {
      let outcome = await call(ACCEPT_PATH, {
        acceptedBy,
        email,
        name,
        personId,
        requestId,
        roleIds,
        seenPersonIds,
      })
      let answer = readOf('acceptance', outcome, readAcceptAnswer)
      if (answer !== null) return answer
      let isRefusal = outcome.kind === 'refused' && outcome.status >= 400 && outcome.status < 500
      return { kind: isRefusal ? 'refused' : 'unanswered' }
    },

    async lookUp({ email, name, requestId }) {
      let outcome = await call(LOOKUP_PATH, { email, name, requestId })
      let lookup = readOf('lookup', outcome, readLookupAnswer)
      return lookup === null ? { kind: 'unanswered' } : { kind: 'answered', lookup }
    },
  }
}
