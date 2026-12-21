import type { MembershipAnswer, MembershipCheck } from './group-membership.server.ts'

/**
 * The membership service's answers, kept in the process by address and group, for an app that
 * asks about a group on more than a sign-in (Portál's sections, Žádosti's queues, Schůzky's
 * organisers, Publikace's answer to Portál).
 *
 * The service takes about a second and a half, so whoever keeps working is never made to wait for
 * it: a yes or a no is returned at once for `SETTLED_TTL`, and from `RECHECK_AHEAD` on it is asked
 * again in the background meanwhile. Only a request that finds an older answer, or none, waits.
 *
 * A "don't know" — the service unavailable, or a group missing from its `allowedGroups` — is kept
 * for `UNSETTLED_TTL`, and never in place of a yes or a no that still holds. A question already on
 * its way is shared, so two pages at once ask once.
 *
 * An answer is dated by the moment it was asked, so a slow one is trusted no longer than a quick
 * one. It stays here: a session is saved whole by the request that loaded it, and an answer written
 * into one from the background could be lost or overwrite a newer one. An app that keeps an answer
 * of its own on top of these would add its time to theirs.
 */

/**
 * How long a yes or a no is trusted: ten minutes. Somebody dropped from a group loses access within
 * that, and the service is not asked on every request.
 */
export const SETTLED_TTL = Temporal.Duration.from({ minutes: 10 })

/**
 * How old a yes or a no is when a request asks the next one without waiting for it: five minutes.
 * It leaves the other five for the next request to come, so only a pause longer than those waits.
 */
export const RECHECK_AHEAD = Temporal.Duration.from({ minutes: 5 })

/**
 * How long a "don't know" is kept before the service is asked again, and how long the background
 * waits after one: a minute. A service that is down is not asked on every page, each waiting its
 * whole timeout, and nobody is stuck without an answer for long.
 */
export const UNSETTLED_TTL = Temporal.Duration.from({ minutes: 1 })

/** How old a "don't know" must be before _Zkusit znovu_ asks again, so a click is not a call. */
export const RETRY_FLOOR = Temporal.Duration.from({ seconds: 10 })

/* Past this many answers the expired ones are dropped when the next is kept. */
const PRUNE_AT = 500

/* The most answers kept: past it the oldest goes too, so a caller asking about made-up addresses
   cannot grow the process without end. */
export const MAX_KEPT = 2000

type Kept = {
  answer: MembershipAnswer
  askedAt: Temporal.Instant
  /** When a question that brought a "don't know" was last asked while this answer held. */
  unansweredAt: Temporal.Instant | null
  until: Temporal.Instant
}

export type GroupAnswers = {
  /**
   * The answer for `email` in `group`, kept or asked now.
   *
   * @param options.renew Asks now even while a yes or a no is kept, for a sign-in that promises to
   *   check the membership. A "don't know" then still leaves the kept answer in force.
   * @param options.retry Drops a kept "don't know" older than `RETRY_FLOOR` first.
   */
  ask(
    email: string,
    group: string,
    options?: { renew?: boolean; retry?: boolean },
  ): Promise<MembershipAnswer>
  /**
   * Settles once no question is under way: for the suite, and for closing a database the app's
   * `check` writes into.
   */
  idle(): Promise<void>
}

function isSettled(answer: MembershipAnswer): boolean {
  return answer.status === 'member' || answer.status === 'not-member'
}

/** Whether `duration` has passed since `from`. */
function hasPassed(from: Temporal.Instant, duration: Temporal.Duration, at: Temporal.Instant) {
  return Temporal.Instant.compare(from.add(duration), at) <= 0
}

/** Whether a kept yes or no is old enough to be asked again ahead of its end. */
function isDueAhead(entry: Kept, at: Temporal.Instant): boolean {
  return (
    isSettled(entry.answer) &&
    hasPassed(entry.askedAt, RECHECK_AHEAD, at) &&
    (entry.unansweredAt === null || hasPassed(entry.unansweredAt, UNSETTLED_TTL, at))
  )
}

/** The answers of `check`, kept as above; `clock` stands in for the time in a test. */
export function createGroupAnswers(
  check: MembershipCheck,
  clock: () => Temporal.Instant = () => Temporal.Now.instant(),
): GroupAnswers {
  let kept = new Map<string, Kept>()
  let asking = new Map<string, Promise<MembershipAnswer>>()

  /** Keeps the answer to a question asked at `askedAt`, and returns the one in force after it. */
  function keep(key: string, answer: MembershipAnswer, askedAt: Temporal.Instant) {
    let held = kept.get(key)
    if (
      !isSettled(answer) &&
      held !== undefined &&
      isSettled(held.answer) &&
      Temporal.Instant.compare(clock(), held.until) < 0
    ) {
      held.unansweredAt = askedAt
      console.error(
        `[auth] a group was asked about again without an answer (${answer.status}); the kept one holds`,
      )
      return held.answer
    }

    /* A map iterates in the order of insertion, and setting a key it has keeps its place: deleted
       first, the first key is always the answer that came the longest ago. */
    kept.delete(key)
    if (kept.size >= PRUNE_AT) {
      for (let [other, entry] of kept) {
        if (Temporal.Instant.compare(entry.until, askedAt) <= 0) kept.delete(other)
      }
    }
    if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value as string)
    let ttl = isSettled(answer) ? SETTLED_TTL : UNSETTLED_TTL
    kept.set(key, { answer, askedAt, unansweredAt: null, until: askedAt.add(ttl) })
    return answer
  }

  /** The question about `key` under way, or a new one asked at `at`. It never rejects. */
  function question(key: string, email: string, group: string, at: Temporal.Instant) {
    let pending = asking.get(key)
    if (pending !== undefined) return pending

    pending = check(email, group)
      /* The kit's check never throws; one that did is a "don't know" like any other. */
      .catch((error: unknown): MembershipAnswer => {
        console.error('[auth] the membership check failed', error)
        return { status: 'unavailable' }
      })
      .then((answer) => {
        asking.delete(key)
        return keep(key, answer, at)
      })
    asking.set(key, pending)
    return pending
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
        hasPassed(entry.askedAt, RETRY_FLOOR, at)
      ) {
        kept.delete(key)
        entry = undefined
      }

      let holds = entry !== undefined && Temporal.Instant.compare(at, entry.until) < 0
      if (entry === undefined || !holds || options.renew === true) {
        return question(key, email, group, at)
      }
      if (isDueAhead(entry, at)) void question(key, email, group, at)
      return Promise.resolve(entry.answer)
    },
    async idle() {
      while (asking.size > 0) await Promise.all(asking.values())
    },
  }
}
