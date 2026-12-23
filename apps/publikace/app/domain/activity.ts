/**
 * Who in the newsroom is active, so that nobody who has lately shown it is asked whether they are
 * still in it, reminded or dropped (#1591).
 */

import type { RosterPerson } from './roster.ts'
import { day, rosterEmail } from './suggestion-rule.ts'
import { type Contribution, nameKey } from './suggestions.ts'

/** The first day whose sign of activity counts in a year's round, three months before September. */
export function activitySince(year: number): Temporal.PlainDate {
  return Temporal.PlainDate.from({ day: 1, month: 6, year })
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
