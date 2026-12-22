import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { eraseDeletedRows, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { CheckedPerson, SamePerson } from '../domain/public/roster-form.ts'
import type { SheetRow } from '../domain/public/roster-sheets.ts'
import { planImport, type Reservation, sheetRoles } from '../domain/roster-import.ts'
import { isSame, type RosterPerson, type RosterRole, sharedEmail } from '../domain/roster.ts'
import { stamp } from '../domain/time.ts'
import {
  rosterEmails,
  rosterPeople,
  type RosterPeopleRow,
  rosterPersonRoles,
  rosterRemovals,
  rosterRoles,
  type RosterRolesRow,
} from './schema.generated.ts'

/**
 * The newsroom roster in the app's database (`16a`): its people, their addresses and roles, and
 * the IDs of those erased on their request.
 */

export type RosterEditor = { email: string; name: string | null }

/** The last sign of who changed a person and when, written with every change. */
type Change = { at: Temporal.Instant; by: RosterEditor }

export type AddPersonOutcome =
  | { id: string; kind: 'added' }
  | { kind: 'same-person'; same: SamePerson }

/** What _Upravit člověka_ came to (`16f`); everything but `saved` wrote nothing. */
export type EditPersonOutcome =
  | { kind: 'changed-meanwhile' }
  | { kind: 'gone' }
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

export type ImportOutcome = { added: number; known: number; reservations: Reservation[] }

export type RosterStore = {
  /** A person in the newsroom from now on, unless the roster has the same one. */
  add(input: Change & { person: CheckedPerson }): Promise<AddPersonOutcome>
  /** The person as the form sent it, while the row is still as the form showed it. */
  edit(
    input: Change & { id: string; person: CheckedPerson; shownAt: Temporal.Instant },
  ): Promise<EditPersonOutcome>
  find(id: string): Promise<RosterPerson | null>
  /** Whether anybody was ever erased, for the import's warning (`16j`). */
  hasRemovals(): Promise<boolean>
  /** Adds whom the sheet has and the roster has not, and brings the roles up to date (`16j`). */
  importSheets(
    input: Change & { contacts: readonly SheetRow[]; roles: readonly SheetRow[] },
  ): Promise<ImportOutcome>
  listPeople(): Promise<RosterPerson[]>
  /** In the web's order. */
  listRoles(): Promise<RosterRole[]>
  /** The people, the roles and the IDs of those erased, as they stood at one moment. */
  readWhole(): Promise<{ people: RosterPerson[]; removedIds: string[]; roles: RosterRole[] }>
  /**
   * Erases the person for good (`16i`), from the database's files too and as the one who changed
   * others, and keeps only the ID they had. `false` when the roster has nobody under it any more.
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

    async hasRemovals() {
      return (await database.count(rosterRemovals)) > 0
    },

    importSheets({ at, by, contacts, roles }) {
      return write(async (transaction) => {
        let kept = await bringRolesUpToDate(transaction, roles)
        let idByName = new Map(kept.map((role) => [role.name, role.id]))
        let plan = planImport(contacts, await readPeople(transaction), new Set(idByName.keys()))
        for (let { emails, isInNewsroom, name, roleNames } of plan.people) {
          let roleIds = roleNames.flatMap((role) => idByName.get(role) ?? [])
          await insertPerson(transaction, {
            at,
            by,
            emails,
            isInNewsroom,
            joinedOn: null,
            name,
            roleIds,
          })
        }
        return {
          added: plan.people.length,
          known: plan.known,
          reservations: plan.reservations,
        }
      })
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
          let marks = [
            { changed_by_name: person.name },
            ...emails.map(({ email }) => ({ changed_by_email: email })),
          ]
          for (let where of marks) {
            await transaction.updateMany(
              rosterPeople,
              { changed_by_email: null, changed_by_name: null },
              { where },
            )
          }
          await transaction.create(rosterRemovals, { id, removed_at: stamp(at) })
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
        let person = {
          hasRoles: (await transaction.count(rosterPersonRoles, { where: { person_id: id } })) > 0,
          name: row.name,
        }
        if (row.is_in_newsroom === isInNewsroom) return { ...person, kind: 'already' }
        await transaction.update(rosterPeople, id, {
          ...changeColumns({ at, by }),
          is_in_newsroom: isInNewsroom,
          left_on: isInNewsroom ? null : today.toString(),
        })
        return { ...person, formerLeftOn: optionalDay(row.left_on), kind: 'changed' }
      })
    },
  }
}

function changeColumns({ at, by }: Change) {
  return { changed_at: stamp(at), changed_by_email: by.email, changed_by_name: by.name }
}

function optionalDay(value: string | null): Temporal.PlainDate | null {
  return value === null ? null : Temporal.PlainDate.from(value)
}

function findSame(
  people: readonly RosterPerson[],
  person: Pick<CheckedPerson, 'emails' | 'name'>,
): SamePerson | null {
  let same = people.find((other) => isSame(other, person))
  if (same === undefined) return null
  return {
    email: sharedEmail(person, same),
    isInNewsroom: same.isInNewsroom,
    name: same.name,
  }
}

async function insertPerson(
  transaction: Database,
  { at, by, isInNewsroom, ...person }: Change & CheckedPerson & { isInNewsroom: boolean },
): Promise<string> {
  let id = newRowId()
  await transaction.create(rosterPeople, {
    ...changeColumns({ at, by }),
    id,
    is_in_newsroom: isInNewsroom,
    joined_on: person.joinedOn,
    left_on: null,
    name: person.name,
  })
  await insertDetails(transaction, id, person)
  return id
}

async function insertDetails(
  transaction: Database,
  id: string,
  { emails, roleIds }: Pick<CheckedPerson, 'emails' | 'roleIds'>,
): Promise<void> {
  for (let [index, email] of emails.entries()) {
    await transaction.create(rosterEmails, { email, person_id: id, position: index + 1 })
  }
  for (let roleId of roleIds) {
    await transaction.create(rosterPersonRoles, { person_id: id, role_id: roleId })
  }
}

/**
 * The roles as the sheet has them, matched by name. One the sheet no longer has stays after them,
 * since somebody may still have it.
 */
async function bringRolesUpToDate(
  transaction: Database,
  rows: readonly SheetRow[],
): Promise<RosterRole[]> {
  let stored = await readRoles(transaction)
  let sheet = sheetRoles(rows)
  let gone = stored.filter((role) => !sheet.some(({ name }) => name === role.name))
  for (let [index, role] of sheet.entries()) {
    let columns = { position: index + 1, web_label: role.webLabel }
    let existing = stored.find(({ name }) => name === role.name)
    if (existing === undefined) {
      await transaction.create(rosterRoles, { ...columns, id: newRowId(), name: role.name })
    } else await transaction.update(rosterRoles, existing.id, columns)
  }
  for (let [index, role] of gone.entries()) {
    await transaction.update(rosterRoles, role.id, { position: sheet.length + index + 1 })
  }
  return (await readRoles(transaction)).map(toRole)
}

function readRoles(database: Database): Promise<RosterRolesRow[]> {
  return database.findMany(rosterRoles, { orderBy: ['position', 'asc'] })
}

function toRole(row: RosterRolesRow): RosterRole {
  return { id: row.id, name: row.name, webLabel: row.web_label }
}

/** Everybody on the roster, in the order written. */
async function readPeople(database: Database): Promise<RosterPerson[]> {
  /* In SQL, because the builder has no `rowid`, the order the people were written in. */
  let result = await database.exec(sql`SELECT * FROM roster_people ORDER BY rowid`)
  let emails = Map.groupBy(
    await database.findMany(rosterEmails, { orderBy: ['position', 'asc'] }),
    (row) => row.person_id,
  )
  let assigned = new Set(
    (await database.findMany(rosterPersonRoles)).map((row) => `${row.person_id} ${row.role_id}`),
  )
  let roles = (await readRoles(database)).map(toRole)
  return readTableRows(rosterPeople, result).map((row) =>
    toPerson(
      row,
      (emails.get(row.id) ?? []).map(({ email }) => email),
      roles.filter((role) => assigned.has(`${row.id} ${role.id}`)),
    ),
  )
}

function toPerson(row: RosterPeopleRow, emails: string[], roles: RosterRole[]): RosterPerson {
  return {
    changedAt: Temporal.Instant.from(row.changed_at),
    changedBy:
      row.changed_by_email === null
        ? null
        : { email: row.changed_by_email, name: row.changed_by_name },
    emails,
    id: row.id,
    isInNewsroom: row.is_in_newsroom,
    joinedOn: optionalDay(row.joined_on),
    leftOn: optionalDay(row.left_on),
    name: row.name,
    roles,
  }
}
