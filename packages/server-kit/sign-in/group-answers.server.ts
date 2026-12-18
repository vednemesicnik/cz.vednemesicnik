import type { MembershipAnswer, MembershipCheck } from './group-membership.server.ts'

/**
 * The membership service's answers, kept in the process by address and group, for an app that
 * asks about a group on more than a sign-in (Portál's sections, Publikace's answer to Portál).
 *
 * A yes or a no is kept 10 minutes, so leaving a group takes effect within that, as a sign-in's
 * answer is trusted. A "don't know" — the service unavailable, or a group missing from its
 * `allowedGroups` — is kept 1 minute, so a service that is down is not asked on every page, and is
 * not stuck for long either (log 0125). A question already on its way is shared, so two pages at
 * once ask once.
 */

/** How long a yes or a no is kept. */
export const SETTLED_TTL = Temporal.Duration.from({ minutes: 10 })

/** How long a "don't know" is kept before the service is asked again. */
export const UNSETTLED_TTL = Temporal.Duration.from({ minutes: 1 })

/** How old a "don't know" must be before _Zkusit znovu_ asks again, so a click is not a call. */
export const RETRY_FLOOR = Temporal.Duration.from({ seconds: 10 })

/* Past this many answers the expired ones are dropped when the next is kept. */
const PRUNE_AT = 500

/* The most answers kept: past it the oldest goes too, so a caller asking about made-up addresses
   cannot grow the process without end. */
export const MAX_KEPT = 2000

type Kept = { answer: MembershipAnswer; askedAt: Temporal.Instant; until: Temporal.Instant }

export type GroupAnswers = {
  /**
   * The answer for `email` in `group`, kept or asked now.
   *
   * @param options.retry Drops a kept "don't know" older than `RETRY_FLOOR` first.
   */
  ask(email: string, group: string, options?: { retry?: boolean }): Promise<MembershipAnswer>
}

function isSettled(answer: MembershipAnswer): boolean {
  return answer.status === 'member' || answer.status === 'not-member'
}

/** The answers of `check`, kept as above; `clock` stands in for the time in a test. */
export function createGroupAnswers(
  check: MembershipCheck,
  clock: () => Temporal.Instant = () => Temporal.Now.instant(),
): GroupAnswers {
  let kept = new Map<string, Kept>()
  let asking = new Map<string, Promise<MembershipAnswer>>()

  function keep(key: string, answer: MembershipAnswer, askedAt: Temporal.Instant) {
    if (kept.size >= PRUNE_AT) {
      for (let [other, entry] of kept) {
        if (Temporal.Instant.compare(entry.until, askedAt) <= 0) kept.delete(other)
      }
    }
    /* A map iterates in the order of insertion, so the first key is the oldest. */
    if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value as string)
    let ttl = isSettled(answer) ? SETTLED_TTL : UNSETTLED_TTL
    kept.set(key, { answer, askedAt, until: askedAt.add(ttl) })
  }

  return {
    ask(email, group, options = {}) {
      let key = `${email.toLowerCase()}\n${group.toLowerCase()}`
      let at = clock()
      let entry = kept.get(key)
      if (
        entry !== undefined &&
        options.retry === true &&
        !isSettled(entry.answer) &&
        Temporal.Instant.compare(entry.askedAt.add(RETRY_FLOOR), at) <= 0
      ) {
        kept.delete(key)
        entry = undefined
      }
      if (entry !== undefined && Temporal.Instant.compare(at, entry.until) < 0) {
        return Promise.resolve(entry.answer)
      }

      let pending = asking.get(key)
      if (pending !== undefined) return pending

      /* The kit's check never throws; a check that did is a "don't know" like any other. */
      let answered = check(email, group).catch((): MembershipAnswer => ({ status: 'unavailable' }))
      pending = answered.then((answer) => {
        asking.delete(key)
        keep(key, answer, at)
        return answer
      })
      asking.set(key, pending)
      return pending
    },
  }
}
