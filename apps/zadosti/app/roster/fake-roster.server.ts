import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { Acceptance, RosterLookup, RosterMatch, RosterPerson } from '../domain/roster.ts'
import type { AcceptQuestion, EnrolmentQuestion, Roster } from './roster.server.ts'

/** Somebody on the fake roster, matched as Publikace matches: by the name and by an address. */
export type FakeRosterPerson = Omit<RosterPerson, 'id' | 'match'>

/**
 * How the fake roster answers an acceptance; `silent` answers no lookup either. The two silences
 * differ in whether the person got there before the answer was lost.
 */
export type FakeRosterMode =
  | 'answers'
  | 'changed'
  | 'refused'
  | 'silent'
  | 'silent-after-write'
  | 'silent-before-write'

export type FakeRoster = {
  /** Every acceptance it was sent, in order. */
  readonly accepted: readonly AcceptQuestion[]
  /** Everybody the enrolments wrote goes, as when Publikace erases a person. */
  eraseAccepted(): void
  readonly mode: FakeRosterMode
  readonly people: readonly FakeRosterPerson[]
  /** The roster itself, as `createZadosti` takes it. */
  roster: Roster
  setMode(mode: FakeRosterMode): void
}

const ROLE_NAMES = [
  'Šéfredaktorka/šéfredaktor',
  'Redaktorka/redaktor',
  'Korektorka/korektor',
  'Fotografka/fotograf',
]

type Kept = FakeRosterPerson & { id: string }
type Written = { acceptance: Acceptance; isErased: boolean }

/**
 * Publikace's roster for the suite and the fake app, in memory: who matches, what an acceptance
 * writes, that an address has one owner and that one enrolment is written once.
 */
export function createFakeRoster(people: readonly FakeRosterPerson[] = []): FakeRoster {
  let kept: Kept[] = people.map((person) => ({ ...person, id: newRowId() }))
  let roles = ROLE_NAMES.map((name) => ({ id: newRowId(), name }))
  let written = new Map<string, Written>()
  let accepted: AcceptQuestion[] = []
  let mode: FakeRosterMode = 'answers'

  function matching({ email, name }: EnrolmentQuestion): RosterPerson[] {
    let strength: RosterMatch[] = ['both', 'email', 'name']
    return kept
      .flatMap((person): RosterPerson[] => {
        let hasEmail = person.emails.includes(email)
        let hasName = person.name === name
        if (!hasEmail && !hasName) return []
        return [{ ...person, match: hasEmail && hasName ? 'both' : hasEmail ? 'email' : 'name' }]
      })
      .toSorted((one, other) => strength.indexOf(one.match) - strength.indexOf(other.match))
  }

  function write({ email, name, personId, requestId, roleIds }: AcceptQuestion): Acceptance {
    let chosen = roles.filter(({ id }) => roleIds.includes(id)).map((role) => role.name)
    let person = kept.find(({ id }) => id === personId)
    let acceptance: Acceptance = {
      name: person?.name ?? name,
      outcome: person === undefined ? 'new' : person.isInNewsroom ? 'member' : 'returned',
      roles: chosen,
    }
    if (person === undefined) {
      kept.push({
        emails: [email],
        id: newRowId(),
        isInNewsroom: true,
        joinedOn: Temporal.Now.plainDateISO(),
        leftOn: null,
        name,
        roles: chosen,
      })
    } else {
      person.emails = [...new Set([...person.emails, email])]
      person.isInNewsroom = true
      person.leftOn = null
      person.roles = [...new Set([...person.roles, ...chosen])]
    }
    written.set(requestId, { acceptance, isErased: false })
    return acceptance
  }

  let roster: Roster = {
    async accept(question) {
      accepted.push(question)
      if (mode === 'silent' || mode === 'silent-before-write') return { kind: 'unanswered' }
      if (mode === 'refused') return { kind: 'refused' }
      let earlier = written.get(question.requestId)
      if (earlier?.isErased) return { kind: 'erased' }
      if (earlier !== undefined) {
        return { acceptance: earlier.acceptance, isRepeated: true, kind: 'accepted' }
      }
      let owner = kept.find(({ emails }) => emails.includes(question.email))
      let isElsewhere = owner !== undefined && owner.id !== question.personId
      if (mode === 'changed' || isElsewhere) return { kind: 'changed' }
      let acceptance = write(question)
      return mode === 'silent-after-write'
        ? { kind: 'unanswered' }
        : { acceptance, isRepeated: false, kind: 'accepted' }
    },

    async lookUp(question) {
      if (mode === 'silent') return { kind: 'unanswered' }
      let before = written.get(question.requestId)
      let earlier: RosterLookup['earlier'] = null
      if (before !== undefined) {
        earlier = before.isErased
          ? { kind: 'erased' }
          : { acceptance: before.acceptance, kind: 'accepted' }
      }
      return { kind: 'answered', lookup: { earlier, people: matching(question), roles } }
    },
  }

  return {
    accepted,
    eraseAccepted() {
      for (let each of written.values()) each.isErased = true
    },
    get mode() {
      return mode
    },
    get people() {
      return kept
    },
    roster,
    setMode(next) {
      mode = next
    },
  }
}
