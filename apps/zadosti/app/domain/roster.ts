/**
 * The newsroom's roster in Publikace as an enrolment meets it: who on it the applicant may already
 * be, the roles, and what an acceptance wrote.
 */

/** What an acceptance did on the roster: a new record, a return, or somebody who stayed. */
export type RosterOutcome = 'member' | 'new' | 'returned'

/** What the acceptance that holds wrote. */
export type Acceptance = {
  /** The person's name on the roster, which may differ from the enrolment's. */
  name: string
  outcome: RosterOutcome
  /** The names of the roles chosen, none for somebody who only stays. */
  roles: string[]
}

/** What the enrolment wrote to the roster before, or that its person has been erased since. */
export type EarlierAcceptance = { acceptance: Acceptance; kind: 'accepted' } | { kind: 'erased' }

/** What of the applicant's the person has: the name, the address or both. */
export type RosterMatch = 'both' | 'email' | 'name'

export type RosterPerson = {
  emails: string[]
  id: string
  isInNewsroom: boolean
  /** `null` where nobody knows it, as `leftOn` is. */
  joinedOn: Temporal.PlainDate | null
  leftOn: Temporal.PlainDate | null
  match: RosterMatch
  name: string
  roles: string[]
}

export type RosterRole = { id: string; name: string }

/** What Publikace says before an enrolment is decided. */
export type RosterLookup = {
  /** `null` while the enrolment wrote nothing. */
  earlier: EarlierAcceptance | null
  /** Only those who match, the strongest match first. */
  people: RosterPerson[]
  /** In the order the web shows them. */
  roles: RosterRole[]
}
