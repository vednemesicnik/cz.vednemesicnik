/**
 * An enrolment to the newsroom that Žádosti asks about: who on the roster the applicant may already
 * be.
 */

import { byLastWord, type RosterPerson } from './roster.ts'
import { nameKey } from './suggestions.ts'

/** Whoever enrols, the name plain and the address as the roster keeps addresses. */
export type Applicant = { email: string; name: string }

/** What of the applicant's somebody on the roster has, the strongest sign first. */
export const ENROLMENT_MATCHES = ['both', 'email', 'name'] as const

export type EnrolmentMatch = (typeof ENROLMENT_MATCHES)[number]

export type EnrolmentCandidate = { match: EnrolmentMatch; person: RosterPerson }

function matchOf(person: RosterPerson, { email, name }: Applicant): EnrolmentMatch | null {
  let isNamed = nameKey(person.name) === nameKey(name)
  if (person.emails.includes(email)) return isNamed ? 'both' : 'email'
  return isNamed ? 'name' : null
}

/** Whom the applicant may already be, the strongest match first and one kind's by surname. */
export function findCandidates(
  people: readonly RosterPerson[],
  applicant: Applicant,
): EnrolmentCandidate[] {
  let candidates = people.flatMap((person) => {
    let match = matchOf(person, applicant)
    return match === null ? [] : [{ match, person }]
  })
  return candidates.toSorted(
    (left, right) =>
      ENROLMENT_MATCHES.indexOf(left.match) - ENROLMENT_MATCHES.indexOf(right.match) ||
      byLastWord(left.person, right.person),
  )
}
