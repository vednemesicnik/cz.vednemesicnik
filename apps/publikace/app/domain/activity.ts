/**
 * Who in the newsroom is active, so that nobody who has lately shown it is asked whether they are
 * still in it, reminded or dropped (#1591).
 */

import type { Issue } from './issue.ts'
import type { RosterPerson } from './roster.ts'
import { day, rosterEmail } from './suggestion-rule.ts'
import { type Contribution, nameKey } from './suggestions.ts'

/**
 * The first day whose sign of activity counts in a year's round: the day the preparation of the issue
 * closed last before September began, so whoever contributed to that issue or later is not asked. Few
 * send anything over the summer, hence never later than 1 June; an issue prepared for long, or closed
 * long ago, never takes it before September of the year before.
 */
export function activitySince(
  year: number,
  issues: readonly Pick<Issue, 'closedAt' | 'startedAt'>[],
): Temporal.PlainDate {
  let september = Temporal.PlainDate.from({ day: 1, month: 9, year })
  let latest = september.subtract({ months: 3 })
  let earliest = september.subtract({ years: 1 })
  let lastClosed = issues
    .flatMap(({ closedAt, startedAt }) => (closedAt === null ? [] : [{ closedAt, startedAt }]))
    .filter(({ closedAt }) => Temporal.PlainDate.compare(day(closedAt), september) < 0)
    .toSorted((one, other) => Temporal.Instant.compare(one.closedAt, other.closedAt))
    .at(-1)
  if (lastClosed === undefined) return latest
  let began = day(lastClosed.startedAt)
  if (Temporal.PlainDate.compare(began, latest) > 0) return latest
  return Temporal.PlainDate.compare(began, earliest) < 0 ? earliest : began
}

type Candidate = Pick<
  RosterPerson,
  'confirmedOn' | 'emails' | 'id' | 'isInNewsroom' | 'joinedOn' | 'name'
>

type Sent = Pick<Contribution, 'at' | 'email' | 'name'>

/**
 * Whose contribution it is: the one person in the newsroom with its address, or, where more of them
 * share it, the one whose name it carries. `null` where that is nobody or cannot be told, since a
 * needless question costs its reader a click and a mistaken sign keeps somebody who left.
 */
function senderOf(
  { email, name }: Sent,
  holders: ReadonlyMap<string, readonly Candidate[]>,
): Candidate | null {
  let sharing = holders.get(rosterEmail(email)) ?? []
  let named = sharing.filter((person) => nameKey(person.name) === nameKey(name))
  let [sender, ...others] = sharing.length > 1 ? named : sharing
  return sender === undefined || others.length > 0 ? null : sender
}

/**
 * The IDs of those in the newsroom with a sign of activity on `since` or later: an article or
 * artworks sent, the day they were last confirmed in the newsroom, or the day they joined.
 */
export function activePeople({
  contributions,
  people,
  since,
}: {
  contributions: readonly Sent[]
  people: readonly Candidate[]
  since: Temporal.PlainDate
}): Set<string> {
  let counts = (date: Temporal.PlainDate | null) =>
    date !== null && Temporal.PlainDate.compare(date, since) >= 0
  let members = people.filter(({ isInNewsroom }) => isInNewsroom)
  let holders = Map.groupBy(
    members.flatMap((person) => person.emails.map((email) => ({ email, person }))),
    ({ email }) => email,
  )
  let peopleByEmail = new Map(
    [...holders].map(([email, held]) => [email, held.map(({ person }) => person)]),
  )
  let senders = contributions
    .filter(({ at }) => counts(day(at)))
    .map((sent) => senderOf(sent, peopleByEmail))
  return new Set([
    ...members
      .filter(({ confirmedOn, joinedOn }) => counts(confirmedOn) || counts(joinedOn))
      .map(({ id }) => id),
    ...senders.flatMap((sender) => (sender === null ? [] : [sender.id])),
  ])
}
