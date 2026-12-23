import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { CheckedPerson, SamePerson } from '../domain/public/roster-form.ts'
import { isSame, type RosterPerson, type RosterRole, sharedEmail } from '../domain/roster.ts'
import { day } from '../domain/suggestion-rule.ts'
import { stamp } from '../domain/time.ts'
import {
  rosterEmails,
  rosterPeople,
  type RosterPeopleRow,
  rosterPersonRoles,
  rosterRoles,
  type RosterRolesRow,
} from './schema.generated.ts'

/**
 * The roster's rows as people, read and written inside the caller's transaction: what the roster
 * and the proposals for it share.
 */

export type RosterEditor = { email: string; name: string | null }

/**
 * The last sign of who changed a person and when, written with every change; `by` is `null` where no
 * editor did, as with the person's own answer whether they are still in the newsroom.
 */
export type Change = { at: Temporal.Instant; by: RosterEditor | null }

export function changeColumns({ at, by }: Change) {
  return {
    changed_at: stamp(at),
    changed_by_email: by?.email ?? null,
    changed_by_name: by?.name ?? null,
  }
}

export function optionalDay(value: string | null): Temporal.PlainDate | null {
  return value === null ? null : Temporal.PlainDate.from(value)
}

export function findSame(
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

export async function insertPerson(
  transaction: Database,
  { at, by, isInNewsroom, ...person }: Change & CheckedPerson & { isInNewsroom: boolean },
): Promise<string> {
  let id = newRowId()
  await transaction.create(rosterPeople, {
    ...changeColumns({ at, by }),
    confirmed_on: isInNewsroom ? day(at).toString() : null,
    id,
    is_in_newsroom: isInNewsroom,
    joined_on: person.joinedOn,
    left_on: null,
    name: person.name,
  })
  await insertDetails(transaction, id, person)
  return id
}

export async function insertDetails(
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

/** Whether the roster still has every role chosen, which an administrator may have removed since. */
export async function hasEveryRole(
  transaction: Database,
  roleIds: readonly string[],
): Promise<boolean> {
  let known = new Set((await readRoles(transaction)).map(({ id }) => id))
  return roleIds.every((id) => known.has(id))
}

/** Adds the address after those the person has; `false` when they have it already. */
export async function addEmail(
  transaction: Database,
  { email, personId }: { email: string; personId: string },
): Promise<boolean> {
  let emails = await transaction.findMany(rosterEmails, { where: { person_id: personId } })
  if (emails.some((one) => one.email === email)) return false
  await transaction.create(rosterEmails, {
    email,
    person_id: personId,
    position: Math.max(0, ...emails.map(({ position }) => position)) + 1,
  })
  return true
}

/**
 * Marks the person as in the newsroom, known to be in it on `today`, or as outside it since then, and
 * says on what day they had left before, for whoever takes the change back.
 */
export async function changeState(
  transaction: Database,
  row: RosterPeopleRow,
  { isInNewsroom, today, ...change }: Change & { isInNewsroom: boolean; today: Temporal.PlainDate },
): Promise<Temporal.PlainDate | null> {
  await transaction.update(rosterPeople, row.id, {
    ...changeColumns(change),
    ...(isInNewsroom ? { confirmed_on: today.toString() } : {}),
    is_in_newsroom: isInNewsroom,
    left_on: isInNewsroom ? null : today.toString(),
  })
  return optionalDay(row.left_on)
}

/** What the toast of a changed state says of the person (`16h`). */
export async function readStateSubject(
  transaction: Database,
  { id, name }: RosterPeopleRow,
): Promise<{ hasRoles: boolean; name: string }> {
  let count = await transaction.count(rosterPersonRoles, { where: { person_id: id } })
  return { hasRoles: count > 0, name }
}

export function readRoles(database: Database): Promise<RosterRolesRow[]> {
  return database.findMany(rosterRoles, { orderBy: ['position', 'asc'] })
}

export function toRole(row: RosterRolesRow): RosterRole {
  return {
    id: row.id,
    isPreselectedForArticles: row.is_preselected_for_articles,
    name: row.name,
    webLabel: row.web_label,
  }
}

/** Everybody on the roster, in the order written. */
export async function readPeople(database: Database): Promise<RosterPerson[]> {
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
    confirmedOn: optionalDay(row.confirmed_on),
    emails,
    id: row.id,
    isInNewsroom: row.is_in_newsroom,
    joinedOn: optionalDay(row.joined_on),
    leftOn: optionalDay(row.left_on),
    name: row.name,
    roles,
  }
}
