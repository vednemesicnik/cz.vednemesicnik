import type { Database } from 'remix/data-table'

import { eraseDeletedRows, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import type { CheckedPerson } from '../domain/public/roster-form.ts'
import type { RosterPerson } from '../domain/roster.ts'
import {
  type ContributionKind,
  countSuggestions,
  type Dismissal,
  rosterEmail,
  suggestedSince,
} from '../domain/suggestion-rule.ts'
import { type Contribution, suggest, type Suggestion, suggestionOf } from '../domain/suggestions.ts'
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
  changeState,
  findSame,
  insertPerson,
  readPeople,
  readStateSubject,
} from './roster-people.server.ts'
import type { AddPersonOutcome, SetStateOutcome } from './roster.server.ts'
import { rosterDismissals, rosterEmails, rosterPeople, rosterRoles } from './schema.generated.ts'

/**
 * Why an address is no proposal, `taken` with whose it is on the roster now (`16r`). An erasure is
 * only ever `gone`: that the person had asked for it is nobody's to know.
 */
export type NotWaiting = { kind: 'dismissed' } | { kind: 'gone' } | { kind: 'taken'; name: string }

export type SuggestionStanding = NotWaiting | { kind: 'waiting'; suggestion: Suggestion }

export type AssignOutcome =
  | NotWaiting
  /** `isReturn` when the address now proposes the person to return (`16t`). */
  | { isInNewsroom: boolean; isReturn: boolean; kind: 'assigned'; name: string }
  | { kind: 'person-gone' }

/**
 * What the return of a person came to (`16w`), as a change of the state does: `already` is one
 * somebody else brought back before. `changed-meanwhile` is a record that lost the address.
 */
export type ReturnOutcome =
  | Exclude<SetStateOutcome, { kind: 'gone' }>
  | NotWaiting
  | { kind: 'changed-meanwhile' | 'person-gone' }

/** `already` is a proposal somebody else dismissed before, with nothing written. */
export type DismissOutcome =
  | { kind: 'already' | 'dismissed'; suggestion: Suggestion }
  | { kind: 'gone' }
  | { kind: 'taken'; name: string }

/** The step whose card stays in the list until the next load (`16r`). */
export type SettledStep = { at: Temporal.Instant; id: string }

/**
 * Whether the editor was told that somebody outside the newsroom has the address. When they were
 * not and somebody has it by now, the proposal is another one than they decided about.
 */
type Seen = { isReturnSeen: boolean }

export type SuggestionStore = {
  /** Adds the address to somebody on the roster, whose roles and state stay (`16q`). */
  assign(input: Change & Seen & { email: string; personId: string }): Promise<AssignOutcome>
  /** Adds the person to the newsroom, while their address is still a proposal (`16p`). */
  confirm(
    input: Change & Seen & { email: string; person: CheckedPerson },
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
  findByEmail(email: string, at: Temporal.Instant, seen?: Seen): Promise<SuggestionStanding>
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
   * Brings somebody outside the newsroom back with the roles they had, while their address proposes
   * them (`16t`).
   */
  returnPerson(
    input: Change & { email: string; personId: string; today: Temporal.PlainDate },
  ): Promise<ReturnOutcome>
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

function suggestionFor(facts: Facts, email: string): Suggestion | undefined {
  return suggest(facts).find((one) => one.email === email)
}

/** As if no editor had dismissed anything; what an erasure holds back stays held back. */
function undismissed(facts: Facts): Facts {
  return { ...facts, dismissals: facts.dismissals.filter(({ reason }) => reason === 'erasure') }
}

function standingOf(facts: Facts, email: string): SuggestionStanding {
  let suggestion = suggestionFor(facts, email)
  if (suggestion !== undefined) return { kind: 'waiting', suggestion }
  if (suggestionFor(undismissed(facts), email) !== undefined) return { kind: 'dismissed' }
  let holder = facts.people.find(
    ({ emails, isInNewsroom }) => isInNewsroom && emails.includes(email),
  )
  return holder === undefined ? { kind: 'gone' } : { kind: 'taken', name: holder.name }
}

/** The proposal the editor decided about, or why it is none any more. */
function standingSeen(facts: Facts, email: string, { isReturnSeen }: Seen): SuggestionStanding {
  let standing = standingOf(facts, email)
  if (isReturnSeen || standing.kind === 'dismissed' || standing.kind === 'taken') return standing
  let holder = facts.people.find(({ emails }) => emails.includes(email))
  return holder === undefined ? standing : { kind: 'taken', name: holder.name }
}

function emailOf(facts: Facts, contributionId: string): string | null {
  let contribution = facts.contributions.find(({ id }) => id === contributionId)
  return contribution === undefined ? null : rosterEmail(contribution.email)
}

export function createSuggestionStore(database: Database): SuggestionStore {
  let write = <T>(run: (transaction: Database) => Promise<T>): Promise<T> =>
    oneAtATime(database, () => database.transaction(run))

  return {
    assign({ at, by, email, isReturnSeen, personId }) {
      return write(async (transaction) => {
        let standing = standingSeen(await readFacts(transaction, at), email, { isReturnSeen })
        if (standing.kind !== 'waiting') return standing
        let person = await transaction.find(rosterPeople, personId)
        if (person === null) return { kind: 'person-gone' }
        let emails = await transaction.findMany(rosterEmails, { where: { person_id: personId } })
        if (emails.some((one) => one.email === email)) return { kind: 'taken', name: person.name }
        await transaction.create(rosterEmails, {
          email,
          person_id: personId,
          position: Math.max(0, ...emails.map(({ position }) => position)) + 1,
        })
        await transaction.update(rosterPeople, personId, changeColumns({ at, by }))
        let left = standingOf(await readFacts(transaction, at), email)
        return {
          isInNewsroom: person.is_in_newsroom,
          isReturn: left.kind === 'waiting',
          kind: 'assigned',
          name: person.name,
        }
      })
    },

    confirm({ at, by, email, isReturnSeen, person }) {
      return write(async (transaction) => {
        let facts = await readFacts(transaction, at)
        let standing = standingSeen(facts, email, { isReturnSeen })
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
        people: await readPeople(database),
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
            await writeDismissals(transaction, {
              at,
              email,
              kinds: dismissed,
              reason: 'dismissal',
            })
            return { kind: 'dismissed', suggestion: { ...suggestion, kinds: dismissed } }
          }
        }
        let former = suggestionFor(undismissed(facts), email)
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

    async findByEmail(email, at, seen = { isReturnSeen: true }) {
      return standingSeen(await readFacts(database, at), email, seen)
    },

    async list(at, settled = null) {
      let facts = await readFacts(database, at)
      let waiting = suggest(facts)
      if (settled === null) return { settled: null, waiting }
      let before = suggest({
        ...facts,
        dismissals: facts.dismissals.filter(
          ({ at: dismissedAt, reason }) =>
            reason === 'erasure' || stamp(dismissedAt) !== stamp(settled.at),
        ),
      })
      let suggestion = suggestionOf(before, settled.id)
      let isWaiting = waiting.some(({ email }) => email === suggestion?.email)
      return { settled: isWaiting ? null : suggestion, waiting }
    },

    restore({ at, undone }) {
      return write(async (transaction) => {
        let dismissal = await transaction.findOne(rosterDismissals, {
          where: { dismissed_at: stamp(undone), reason: 'dismissal' },
        })
        if (dismissal === null) return false
        let { dismissed_at, email, reason } = dismissal
        await transaction.deleteMany(rosterDismissals, { where: { dismissed_at, email, reason } })
        return standingOf(await readFacts(transaction, at), email).kind === 'waiting'
      })
    },

    returnPerson({ at, by, email, personId, today }) {
      return write(async (transaction) => {
        let person = await transaction.find(rosterPeople, personId)
        if (person === null) return { kind: 'person-gone' }
        let subject = await readStateSubject(transaction, person)
        if (person.is_in_newsroom) return { ...subject, kind: 'already' }
        let facts = await readFacts(transaction, at)
        let hasEmail = facts.people.some(
          ({ emails, id }) => id === personId && emails.includes(email),
        )
        if (!hasEmail) return { kind: 'changed-meanwhile' }
        let standing = standingOf(facts, email)
        if (standing.kind !== 'waiting') return standing
        let formerLeftOn = await changeState(transaction, person, {
          at,
          by,
          isInNewsroom: true,
          today,
        })
        return { ...subject, formerLeftOn, kind: 'changed' }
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
