import type { Database } from 'remix/data-table'

import { eraseDeletedRows, oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { CheckedPerson, SamePerson } from '../domain/public/roster-form.ts'
import type { SheetRow } from '../domain/public/roster-sheets.ts'
import { planImport, type Reservation, sheetRoles } from '../domain/roster-import.ts'
import {
  isSameRoleName,
  type RosterPerson,
  type RosterRole,
  WRITER_ROLE_NAME,
} from '../domain/roster.ts'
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
  rosterPersonRoles,
  rosterRemovals,
  rosterRoles,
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
      await transaction.create(rosterRoles, {
        ...columns,
        id: newRowId(),
        is_preselected_for_articles: false,
        name: role.name,
      })
    } else await transaction.update(rosterRoles, existing.id, columns)
  }
  for (let [index, role] of gone.entries()) {
    await transaction.update(rosterRoles, role.id, { position: sheet.length + index + 1 })
  }
  await markArticleRole(transaction)
  return (await readRoles(transaction)).map(toRole)
}

/** Marks the writer's role as the one filled in for an article (`16p`), while no role has the mark. */
async function markArticleRole(transaction: Database): Promise<void> {
  let roles = await readRoles(transaction)
  if (roles.some((role) => role.is_preselected_for_articles)) return
  let writer = roles.find((role) => isSameRoleName(role.name, WRITER_ROLE_NAME))
  if (writer === undefined) return
  await transaction.update(rosterRoles, writer.id, { is_preselected_for_articles: true })
}
