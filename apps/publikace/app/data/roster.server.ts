import type { Database } from 'remix/data-table'

import { eraseDeletedRows, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import type { CheckedPerson, SamePerson } from '../domain/public/roster-form.ts'
import { isSameName, type RosterPerson, type RosterRole } from '../domain/roster.ts'
import { stamp } from '../domain/time.ts'
import { markErased } from './roster-dismissals.server.ts'
import {
  type Change,
  changeColumns,
  changeState,
  findSame,
  hasEveryRole,
  insertDetails,
  insertPerson,
  readPeople,
  readRoles,
  readStateSubject,
  toRole,
} from './roster-people.server.ts'
import {
  rosterEmails,
  rosterPeople,
  type RosterPeopleRow,
  rosterPersonRoles,
  rosterRemovals,
} from './schema.generated.ts'

/**
 * The newsroom roster in the app's database (`16a`): its people, their addresses and roles, and
 * the IDs of those erased on their request.
 */

/** `role-gone` when a chosen role was removed meanwhile; nothing is written then. */
export type AddPersonOutcome =
  | { id: string; kind: 'added' }
  | { kind: 'role-gone' }
  | { kind: 'same-person'; same: SamePerson }

/** What _Upravit člověka_ came to (`16f`); everything but `saved` wrote nothing. */
export type EditPersonOutcome =
  | { kind: 'changed-meanwhile' }
  | { kind: 'gone' }
  | { kind: 'role-gone' }
  | { kind: 'same-person'; same: SamePerson }
  | { kind: 'saved' }

/**
 * What a change of the state came to (`16h`). `already` is a state somebody else set before, with
 * nothing written; `changed` carries the day the person had left on, for _Vrátit_. `hasRoles` tells
 * whether the web shows the person while they are in the newsroom.
 */
export type SetStateOutcome =
  | { hasRoles: boolean; kind: 'already'; name: string }
  | {
      formerLeftOn: Temporal.PlainDate | null
      hasRoles: boolean
      kind: 'changed'
      name: string
    }
  | { kind: 'gone' }

export type RestoreStateOutcome = 'changed-meanwhile' | 'gone' | 'restored'

export type RosterStore = {
  /** A person in the newsroom from now on, unless the roster has the same one. */
  add(input: Change & { person: CheckedPerson }): Promise<AddPersonOutcome>
  /** The person as the form sent it, while the row is still as the form showed it. */
  edit(
    input: Change & { id: string; person: CheckedPerson; shownAt: Temporal.Instant },
  ): Promise<EditPersonOutcome>
  find(id: string): Promise<RosterPerson | null>
  listPeople(): Promise<RosterPerson[]>
  /** In the web's order. */
  listRoles(): Promise<RosterRole[]>
  /** The people, the roles and the IDs of those erased, as they stood at one moment. */
  readWhole(): Promise<{ people: RosterPerson[]; removedIds: string[]; roles: RosterRole[] }>
  /**
   * Erases the person for good (`16i`), from the database's files too and as the one who changed
   * others, and keeps the ID they had. The addresses they sent something from lately are marked, or
   * they would propose the erased person at once (`16r`). `false` when the roster has nobody under it
   * any more.
   */
  remove(id: string, at: Temporal.Instant): Promise<boolean>
  /** Takes back the change of the state made at `undone`, and only that one (`16h`). */
  restoreState(
    input: Change & {
      id: string
      isInNewsroom: boolean
      leftOn: Temporal.PlainDate | null
      undone: Temporal.Instant
    },
  ): Promise<RestoreStateOutcome>
  /** Marks the person as outside the newsroom since `today`, or as in it again. */
  setState(
    input: Change & { id: string; isInNewsroom: boolean; today: Temporal.PlainDate },
  ): Promise<SetStateOutcome>
}

export function createRosterStore(database: Database): RosterStore {
  let write = <T>(run: (transaction: Database) => Promise<T>): Promise<T> =>
    oneAtATime(database, () => database.transaction(run))

  return {
    add({ at, by, person }) {
      return write(async (transaction) => {
        let same = findSame(await readPeople(transaction), person)
        if (same !== null) return { kind: 'same-person', same }
        if (!(await hasEveryRole(transaction, person.roleIds))) return { kind: 'role-gone' }
        let id = await insertPerson(transaction, { at, by, ...person, isInNewsroom: true })
        return { id, kind: 'added' }
      })
    },

    edit({ at, by, id, person, shownAt }) {
      return write(async (transaction) => {
        let row = await transaction.find(rosterPeople, id)
        if (row === null) return { kind: 'gone' }
        if (row.changed_at !== stamp(shownAt)) return { kind: 'changed-meanwhile' }
        let others = (await readPeople(transaction)).filter((other) => other.id !== id)
        let same = findSame(others, person)
        if (same !== null) return { kind: 'same-person', same }
        if (!(await hasEveryRole(transaction, person.roleIds))) return { kind: 'role-gone' }

        await transaction.update(rosterPeople, id, {
          ...changeColumns({ at, by }),
          joined_on: person.joinedOn,
          name: person.name,
        })
        await transaction.deleteMany(rosterEmails, { where: { person_id: id } })
        await transaction.deleteMany(rosterPersonRoles, { where: { person_id: id } })
        await insertDetails(transaction, id, person)
        return { kind: 'saved' }
      })
    },

    async find(id) {
      return (await readPeople(database)).find((person) => person.id === id) ?? null
    },

    listPeople() {
      return readPeople(database)
    },

    async listRoles() {
      return (await readRoles(database)).map(toRole)
    },

    readWhole() {
      return write(async (transaction) => {
        let removals = await transaction.findMany(rosterRemovals, { orderBy: ['id', 'asc'] })
        return {
          people: await readPeople(transaction),
          removedIds: removals.map(({ id }) => id),
          roles: (await readRoles(transaction)).map(toRole),
        }
      })
    },

    remove(id, at) {
      return oneAtATime(database, async () => {
        let isRemoved = await database.transaction(async (transaction) => {
          let person = await transaction.find(rosterPeople, id)
          if (person === null) return false
          let emails = await transaction.findMany(rosterEmails, { where: { person_id: id } })
          /* The addresses and the roles go with the row, by the tables' own `ON DELETE CASCADE`. */
          await transaction.deleteMany(rosterPeople, { where: { id } })
          /* An editor who is erased is not kept as the last one who changed somebody else either.
             The account they signed in with need not be on the roster, so the name counts too. */
          let isTheirs = (row: RosterPeopleRow) =>
            emails.some(({ email }) => email === row.changed_by_email) ||
            (row.changed_by_name !== null && isSameName(row.changed_by_name, person.name))
          for (let row of (await transaction.findMany(rosterPeople)).filter(isTheirs)) {
            await transaction.update(rosterPeople, row.id, {
              changed_by_email: null,
              changed_by_name: null,
            })
          }
          await transaction.create(rosterRemovals, { id, removed_at: stamp(at) })
          await markErased(transaction, {
            at,
            emails: emails.map(({ email }) => email),
            name: person.name,
          })
          return true
        })
        if (isRemoved) await eraseDeletedRows(database)
        return isRemoved
      })
    },

    restoreState({ at, by, id, isInNewsroom, leftOn, undone }) {
      return write(async (transaction) => {
        let row = await transaction.find(rosterPeople, id)
        if (row === null) return 'gone'
        if (row.changed_at !== stamp(undone) || row.is_in_newsroom === isInNewsroom) {
          return 'changed-meanwhile'
        }
        await transaction.update(rosterPeople, id, {
          ...changeColumns({ at, by }),
          is_in_newsroom: isInNewsroom,
          left_on: isInNewsroom ? null : (leftOn?.toString() ?? null),
        })
        return 'restored'
      })
    },

    setState({ at, by, id, isInNewsroom, today }) {
      return write(async (transaction) => {
        let row = await transaction.find(rosterPeople, id)
        if (row === null) return { kind: 'gone' }
        let subject = await readStateSubject(transaction, row)
        if (row.is_in_newsroom === isInNewsroom) return { ...subject, kind: 'already' }
        let formerLeftOn = await changeState(transaction, row, { at, by, isInNewsroom, today })
        return { ...subject, formerLeftOn, kind: 'changed' }
      })
    },
  }
}
