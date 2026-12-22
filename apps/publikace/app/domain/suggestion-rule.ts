/**
 * Whether something sent proposes its sender for the newsroom roster: it does when it came after the
 * roster's last word about them (`16l`, `16t`). The list of the proposals and their count both ask
 * here, so they cannot disagree.
 */

import { inPrague } from '@vednemesicnik/server-kit/prague-time.ts'

import type { RosterPerson } from './roster.ts'

/** What somebody sent. A dismissal holds for one of the two. */
export type ContributionKind = 'article' | 'artworks'

/** What decides whether a contribution proposes its sender. */
export type Sender = {
  at: Temporal.Instant
  /** As typed into the form. */
  email: string
  kind: ContributionKind
}

export type Dismissal = {
  at: Temporal.Instant
  email: string
  kind: ContributionKind
  /**
   * An editor-in-chief's `dismissal` holds for whatever comes in its twelve months. An `erasure`
   * from the roster holds for what was sent before it: what comes later is the person's own decision.
   */
  reason: 'dismissal' | 'erasure'
}

/** Whoever has the addresses on the roster, and since when they are outside the newsroom. */
export type Holder = Pick<RosterPerson, 'emails' | 'isInNewsroom' | 'leftOn'>

/** How long a contribution proposes its sender, and how long a dismissal holds. */
const KEPT_FOR = Temporal.Duration.from({ months: 12 })

/** The moment since which a contribution and a dismissal count; calendar months, in UTC. */
export function suggestedSince(now: Temporal.Instant): Temporal.Instant {
  return now.toZonedDateTimeISO('UTC').subtract(KEPT_FOR).toInstant()
}

/** An address as the roster keeps it. */
export function rosterEmail(email: string): string {
  return email.normalize('NFC').trim().toLowerCase()
}

/** The day in Prague, by which the roster keeps when somebody left. */
export function day(at: Temporal.Instant): Temporal.PlainDate {
  return inPrague(at).toPlainDate()
}

/**
 * The last day somebody in the newsroom had the address, when nobody in it has it now; `null` where
 * no such day is known.
 */
function lastLeftOn(holders: readonly Holder[]): Temporal.PlainDate | null {
  return holders
    .flatMap(({ leftOn }) => (leftOn === null ? [] : [leftOn]))
    .reduce<Temporal.PlainDate | null>(
      (last, leftOn) =>
        last === null || Temporal.PlainDate.compare(leftOn, last) > 0 ? leftOn : last,
      null,
    )
}

/** Those who are proposed for the roster by what they sent. */
export function waitingOf<Sent extends Sender>(
  sent: readonly Sent[],
  dismissals: readonly Dismissal[],
  people: readonly Holder[],
): Sent[] {
  let holders = Map.groupBy(
    people.flatMap((person) => person.emails.map((email) => ({ email, person }))),
    ({ email }) => email,
  )
  let dismissed = Map.groupBy(dismissals, ({ email, kind }) => `${kind} ${email}`)
  return sent.filter((one) => {
    let email = rosterEmail(one.email)
    let known = (holders.get(email) ?? []).map(({ person }) => person)
    if (known.some(({ isInNewsroom }) => isInNewsroom)) return false
    let leftOn = lastLeftOn(known)
    let isSinceLeaving = (at: Temporal.Instant) =>
      leftOn === null || Temporal.PlainDate.compare(day(at), leftOn) > 0
    if (!isSinceLeaving(one.at)) return false
    return !(dismissed.get(`${one.kind} ${email}`) ?? []).some(({ at, reason }) =>
      reason === 'erasure' ? Temporal.Instant.compare(one.at, at) <= 0 : isSinceLeaving(at),
    )
  })
}

/** How many proposals there are, one for each address. */
export function countSuggestions({
  dismissals,
  people,
  senders,
}: {
  dismissals: readonly Dismissal[]
  people: readonly Holder[]
  senders: readonly Sender[]
}): number {
  let waiting = waitingOf(senders, dismissals, people)
  return new Set(waiting.map(({ email }) => rosterEmail(email))).size
}
