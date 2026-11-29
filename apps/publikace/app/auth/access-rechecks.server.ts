import type { ReportError } from '../report.server.ts'
import type { AccessDecision, AccessRefusal } from './access.server.ts'
import {
  AUTHORIZATION_TTL_MS,
  type StoredEditor,
  storedPerson,
  UNSETTLED_RETRY_MS,
} from './session.server.ts'

/** A definite answer a re-check in the background came back with. */
export type RecheckAnswer =
  | { allowed: true; decidedAt: number; stored: StoredEditor }
  | {
      allowed: false
      decidedAt: number
      email: string
      reason: Exclude<AccessRefusal, 'unavailable'>
    }

/**
 * The answers about access asked while a request went on without them (#1123), kept in the
 * process by address and never in a session row: the session is saved whole by the request that
 * loaded it, so an answer written there from outside could be lost, or a "no" overwritten by a
 * concurrent save. The next request takes a newer answer into its own session.
 *
 * Only a definite answer is kept: a settled "yes", or a "no". A "don't know", or a "yes" a service
 * did not fully answer, leaves the session's answer as it is, until the request that finds it
 * expired asks and waits as it always did.
 */
export type AccessRechecks = {
  /** The answer asked for the address after `since` (epoch ms), when there is one. */
  newer(email: string, since: number): RecheckAnswer | null
  /**
   * Asks in the background, unless a re-check for the address is under way or the last one, less
   * than a minute ago, came back with nothing kept.
   */
  start(email: string, ask: () => Promise<AccessDecision>): void
  /** Settles once no re-check is under way, for the suite and for closing the database after. */
  idle(): Promise<void>
}

export function createAccessRechecks(options: {
  now?: () => number
  reportError: ReportError
}): AccessRechecks {
  let now = options.now ?? Date.now
  let answers = new Map<string, RecheckAnswer>()
  let running = new Map<string, Promise<void>>()
  /* When an address last got an answer that was not kept: through an outage it is asked again a
     minute later, as a waiting request would, not on every request. */
  let unansweredAt = new Map<string, number>()

  /* Dated when it was asked, so a sign-in while the ask was under way stays newer than its answer. */
  let keep = (email: string, decision: AccessDecision, askedAt: number) => {
    if (decision.allowed && decision.isSettled) {
      let stored = storedPerson(decision, askedAt)
      answers.set(email, { allowed: true, decidedAt: askedAt, stored })
    } else if (!decision.allowed && decision.reason !== 'unavailable') {
      answers.set(email, {
        allowed: false,
        decidedAt: askedAt,
        email: decision.email,
        reason: decision.reason,
      })
    } else {
      unansweredAt.set(email, askedAt)
      return
    }
    unansweredAt.delete(email)
  }

  return {
    newer(email, since) {
      let answer = answers.get(email)
      if (answer === undefined) return null
      /* A session older than such an answer has expired by now and asks for itself. */
      if (answer.decidedAt + AUTHORIZATION_TTL_MS <= now()) {
        answers.delete(email)
        return null
      }
      return answer.decidedAt > since ? answer : null
    },
    start(email, ask) {
      if (running.has(email)) return
      let unanswered = unansweredAt.get(email)
      if (unanswered !== undefined && now() < unanswered + UNSETTLED_RETRY_MS) return
      let askedAt = now()
      let recheck = ask()
        .then((decision) => keep(email, decision, askedAt))
        .catch((error: unknown) => {
          unansweredAt.set(email, askedAt)
          console.error('[auth] a re-check of access in the background failed:', error)
          options.reportError(error, 'auth')
        })
        .finally(() => running.delete(email))
      running.set(email, recheck)
    },
    async idle() {
      while (running.size > 0) await Promise.all(running.values())
    },
  }
}
