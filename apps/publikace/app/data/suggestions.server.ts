import type { Database } from 'remix/data-table'

import { eraseDeletedRows, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import type { CheckedPerson } from '../domain/public/roster-form.ts'
import type { RosterPerson } from '../domain/roster.ts'
import {
  type Contribution,
  type ContributionKind,
  countSuggestions,
  type Dismissal,
  rosterEmail,
  suggest,
  suggestedSince,
  type Suggestion,
  suggestionOf,
} from '../domain/suggestions.ts'
import { stamp } from '../domain/time.ts'
import { readContributions, readSenders } from './contributions.server.ts'
import {
  deleteExpiredDismissals,
  readDismissals,
  writeDismissals,
} from './roster-dismissals.server.ts'
import {
  type Change,
  changeColumns,
  findSame,
  insertPerson,
  readPeople,
} from './roster-people.server.ts'
import type { AddPersonOutcome } from './roster.server.ts'
import { rosterDismissals, rosterEmails, rosterPeople, rosterRoles } from './schema.generated.ts'

/** Why an address is no proposal, `taken` with whose it is on the roster now (`16r`). */
export type NotWaiting = { kind: 'dismissed' } | { kind: 'gone' } | { kind: 'taken'; name: string }

export type SuggestionStanding = NotWaiting | { kind: 'waiting'; suggestion: Suggestion }

export type AssignOutcome =
  | NotWaiting
  | { isInNewsroom: boolean; kind: 'assigned'; name: string }
  | { kind: 'person-gone' }

/** `already` is a proposal somebody else dismissed before, with nothing written. */
export type DismissOutcome =
  | { kind: 'already' | 'dismissed'; suggestion: Suggestion }
  | { kind: 'gone' }
  | { kind: 'taken'; name: string }

/** The step whose card stays in the list until the next load (`16r`). */
export type SettledStep = { at: Temporal.Instant; id: string }

export type SuggestionStore = {
  /** Adds the address to somebody on the roster, whose roles and state stay (`16q`). */
  assign(input: Change & { email: string; personId: string }): Promise<AssignOutcome>
  /** Adds the person to the newsroom, while their address is still a proposal (`16p`). */
  confirm(
    input: Change & { email: string; person: CheckedPerson },
  ): Promise<AddPersonOutcome | NotWaiting>
  count(at: Temporal.Instant): Promise<number>
  /** Stops proposing the address for the kinds of contribution the editor saw (`16r`). */
  dismiss(input: {
    at: Temporal.Instant
    email: string
    kinds: readonly ContributionKind[]
  }): Promise<DismissOutcome>
  /** How the proposal that one of its contributions names stands. */
  find(contributionId: string, at: Temporal.Instant): Promise<SuggestionStanding>
  findByEmail(email: string, at: Temporal.Instant): Promise<SuggestionStanding>
  /** The proposals, and the one that `settled` dismissed, unless its address is one of them. */
  list(
    at: Temporal.Instant,
    settled?: SettledStep | null,
  ): Promise<{ settled: Suggestion | null; waiting: Suggestion[] }>
  /**
   * Takes back the dismissal made at `undone`, whatever became of the contributions since; `false`
   * when there is no proposal to bring back.
   */
  restore(input: { at: Temporal.Instant; undone: Temporal.Instant }): Promise<boolean>
  /**
   * Deletes the dismissals older than their twelve months, and leaves nothing of any deleted row in
   * the database's files, an erasure from the roster that met them in use included.
   */
  sweep(at: Temporal.Instant): Promise<number>
  /** Takes the address back from the person it was assigned to at `undone`. */
  unassign(
    input: Change & { personId: string; undone: Temporal.Instant },
  ): Promise<'changed-meanwhile' | 'gone' | 'restored'>
}

type Facts = { contributions: Contribution[]; dismissals: Dismissal[]; people: RosterPerson[] }

/** Without the roles of the import nobody can be added, so nobody is proposed (`16n`). */
async function readFacts(database: Database, at: Temporal.Instant): Promise<Facts> {
  let since = suggestedSince(at)
  let hasRoles = (await database.count(rosterRoles)) > 0
  return {
    contributions: hasRoles ? await readContributions(database, since) : [],
    dismissals: await readDismissals(database, since),
    people: await readPeople(database),
  }
}

function standingOf(facts: Facts, email: string): SuggestionStanding {
  let suggestion = suggest(facts).find((one) => one.email === email)
  if (suggestion !== undefined) return { kind: 'waiting', suggestion }
  let holder = facts.people.find(({ emails }) => emails.includes(email))
  if (holder !== undefined) return { kind: 'taken', name: holder.name }
  let isDismissed = facts.contributions.some((one) => rosterEmail(one.email) === email)
  return { kind: isDismissed ? 'dismissed' : 'gone' }
}

function emailOf(facts: Facts, contributionId: string): string | null {
  let contribution = facts.contributions.find(({ id }) => id === contributionId)
  return contribution === undefined ? null : rosterEmail(contribution.email)
}

export function createSuggestionStore(database: Database): SuggestionStore {
  let write = <T>(run: (transaction: Database) => Promise<T>): Promise<T> =>
    oneAtATime(database, () => database.transaction(run))

  return {
    assign({ at, by, email, personId }) {
      return write(async (transaction) => {
        let standing = standingOf(await readFacts(transaction, at), email)
        if (standing.kind !== 'waiting') return standing
        let person = await transaction.find(rosterPeople, personId)
        if (person === null) return { kind: 'person-gone' }
        let emails = await transaction.findMany(rosterEmails, { where: { person_id: personId } })
        await transaction.create(rosterEmails, {
          email,
          person_id: personId,
          position: Math.max(0, ...emails.map(({ position }) => position)) + 1,
        })
        await transaction.update(rosterPeople, personId, changeColumns({ at, by }))
        return { isInNewsroom: person.is_in_newsroom, kind: 'assigned', name: person.name }
      })
    },

    confirm({ at, by, email, person }) {
      return write(async (transaction) => {
        let facts = await readFacts(transaction, at)
        let standing = standingOf(facts, email)
        if (standing.kind !== 'waiting') return standing
        /* The proposal's own address always comes along, or the person would be proposed again. */
        let emails = [email, ...person.emails.filter((other) => other !== email)]
        let same = findSame(facts.people, { ...person, emails })
        if (same !== null) return { kind: 'same-person', same }
        let id = await insertPerson(transaction, { ...person, at, by, emails, isInNewsroom: true })
        return { id, kind: 'added' }
      })
    },

    async count(at) {
      if ((await database.count(rosterRoles)) === 0) return 0
      let since = suggestedSince(at)
      return countSuggestions({
        dismissals: await readDismissals(database, since),
        rosterEmails: (await database.findMany(rosterEmails)).map(({ email }) => email),
        senders: await readSenders(database, since),
      })
    },

    dismiss({ at, email, kinds }) {
      return write(async (transaction) => {
        let facts = await readFacts(transaction, at)
        let standing = standingOf(facts, email)
        if (standing.kind === 'taken' || standing.kind === 'gone') return standing
        if (standing.kind === 'waiting') {
          let { suggestion } = standing
          let dismissed = suggestion.kinds.filter((kind) => kinds.includes(kind))
          if (dismissed.length > 0) {
            await writeDismissals(transaction, { at, email, kinds: dismissed })
            return { kind: 'dismissed', suggestion: { ...suggestion, kinds: dismissed } }
          }
        }
        let former = suggest({ ...facts, dismissals: [] }).find((one) => one.email === email)
        if (former === undefined) return { kind: 'gone' }
        return {
          kind: 'already',
          suggestion: { ...former, kinds: former.kinds.filter((kind) => kinds.includes(kind)) },
        }
      })
    },

    async find(contributionId, at) {
      let facts = await readFacts(database, at)
      let email = emailOf(facts, contributionId)
      return email === null ? { kind: 'gone' } : standingOf(facts, email)
    },

    async findByEmail(email, at) {
      return standingOf(await readFacts(database, at), email)
    },

    async list(at, settled = null) {
      let facts = await readFacts(database, at)
      let waiting = suggest(facts)
      if (settled === null) return { settled: null, waiting }
      let before = suggest({
        ...facts,
        dismissals: facts.dismissals.filter((one) => stamp(one.at) !== stamp(settled.at)),
      })
      let suggestion = suggestionOf(before, settled.id)
      let isWaiting = waiting.some(({ email }) => email === suggestion?.email)
      return { settled: isWaiting ? null : suggestion, waiting }
    },

    restore({ at, undone }) {
      return write(async (transaction) => {
        let dismissal = await transaction.findOne(rosterDismissals, {
          where: { dismissed_at: stamp(undone) },
        })
        if (dismissal === null) return false
        let { dismissed_at, email } = dismissal
        await transaction.deleteMany(rosterDismissals, { where: { dismissed_at, email } })
        return standingOf(await readFacts(transaction, at), email).kind === 'waiting'
      })
    },

    sweep(at) {
      return oneAtATime(database, async () => {
        let deleted = await deleteExpiredDismissals(database, suggestedSince(at))
        if (!(await eraseDeletedRows(database))) {
          throw new Error('Deleted rows may still be in the database file')
        }
        return deleted
      })
    },

    unassign({ at, by, personId, undone }) {
      return write(async (transaction) => {
        let person = await transaction.find(rosterPeople, personId)
        if (person === null) return 'gone'
        if (person.changed_at !== stamp(undone)) return 'changed-meanwhile'
        /* Nothing changed the person since, so the address assigned is still the last one. */
        let emails = await transaction.findMany(rosterEmails, {
          orderBy: ['position', 'desc'],
          where: { person_id: personId },
        })
        let last = emails[0]
        if (last === undefined) return 'changed-meanwhile'
        await transaction.deleteMany(rosterEmails, {
          where: { person_id: personId, position: last.position },
        })
        await transaction.update(rosterPeople, personId, changeColumns({ at, by }))
        return 'restored'
      })
    },
  }
}
