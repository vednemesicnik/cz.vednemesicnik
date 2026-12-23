/**
 * Who in the newsroom is active, so that nobody who has lately shown it is asked whether they are
 * still in it, reminded or dropped (#1591).
 */

import { yearBefore } from './activity-round.ts'
import type { RosterPerson } from './roster.ts'
import { day, rosterEmail } from './suggestion-rule.ts'
import { type Contribution, nameKey } from './suggestions.ts'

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
 * The IDs of those in the newsroom who are active in the round that begins on `beginsOn`: they sent
 * an article or artworks on `contributionsSince` or later; or they joined, were added, returned or
 * accepted within the year before the round or later; or they answered that they are still in the
 * newsroom in this round or the one before it. So an answer spares the next question and no more,
 * and whoever only ever answers is asked in every other round, once a year.
 */
export function activePeople({
  answered,
  beginsOn,
  contributions,
  contributionsSince,
  people,
}: {
  /** The IDs of those who answered so in either round. */
  answered: ReadonlySet<string>
  beginsOn: Temporal.PlainDate
  contributions: readonly Sent[]
  contributionsSince: Temporal.PlainDate
  people: readonly Candidate[]
}): Set<string> {
  let cameSince = yearBefore(beginsOn)
  let hasCome = (date: Temporal.PlainDate | null) =>
    date !== null && Temporal.PlainDate.compare(date, cameSince) >= 0
  let members = people.filter(({ isInNewsroom }) => isInNewsroom)
  let holders = Map.groupBy(
    members.flatMap((person) => person.emails.map((email) => ({ email, person }))),
    ({ email }) => email,
  )
  let peopleByEmail = new Map(
    [...holders].map(([email, held]) => [email, held.map(({ person }) => person)]),
  )
  let senders = contributions
    .filter(({ at }) => Temporal.PlainDate.compare(day(at), contributionsSince) >= 0)
    .map((sent) => senderOf(sent, peopleByEmail))
  return new Set([
    ...members
      .filter(
        ({ confirmedOn, id, joinedOn }) =>
          hasCome(confirmedOn) || hasCome(joinedOn) || answered.has(id),
      )
      .map(({ id }) => id),
    ...senders.flatMap((sender) => (sender === null ? [] : [sender.id])),
  ])
}
