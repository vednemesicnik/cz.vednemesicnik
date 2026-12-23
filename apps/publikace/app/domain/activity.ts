/**
 * Who in the newsroom is active, so that nobody who has lately shown it is asked whether they are
 * still in it, reminded or dropped (#1591).
 */

import { yearBefore } from './activity-round.ts'
import { holdersByEmail, type RosterPerson } from './roster.ts'
import { day, rosterEmail } from './suggestion-rule.ts'
import type { Contribution } from './suggestions.ts'

type Candidate = Pick<RosterPerson, 'cameOn' | 'emails' | 'id' | 'isInNewsroom' | 'joinedOn'>

type Sent = Pick<Contribution, 'at' | 'email'>

/**
 * Why somebody counts as active: they sent something, came to the newsroom, or answered that they are
 * still in it.
 */
export type ActivityReason = 'answered' | 'came' | 'contributed'

/**
 * Those in the newsroom who are active in the round that begins on `beginsOn`, by their ID, each with
 * the first reason that holds: they sent an article or artworks on `contributionsSince` or later; or
 * they joined, were added, returned or accepted within the year before the round or later; or they
 * answered that they are still in the newsroom in this round or the one before it. So an answer
 * spares the next question and no more, and whoever only ever answers is asked in every other round,
 * once a year.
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
}): Map<string, ActivityReason> {
  let cameSince = yearBefore(beginsOn)
  let hasCome = (date: Temporal.PlainDate | null) =>
    date !== null && Temporal.PlainDate.compare(date, cameSince) >= 0
  let members = people.filter(({ isInNewsroom }) => isInNewsroom)
  let holders = holdersByEmail(members)
  let senders = new Set(
    contributions
      .filter(({ at }) => Temporal.PlainDate.compare(day(at), contributionsSince) >= 0)
      .flatMap(({ email }) => holders.get(rosterEmail(email))?.id ?? []),
  )
  let reasonOf = ({ cameOn, id, joinedOn }: Candidate): ActivityReason | null => {
    if (senders.has(id)) return 'contributed'
    if (hasCome(cameOn) || hasCome(joinedOn)) return 'came'
    return answered.has(id) ? 'answered' : null
  }
  return new Map(
    members.flatMap((person): [string, ActivityReason][] => {
      let reason = reasonOf(person)
      return reason === null ? [] : [[person.id, reason]]
    }),
  )
}
