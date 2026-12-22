import type { Database } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { CheckedRole } from '../domain/public/role-form.ts'
import { isSameRoleName, WRITER_ROLE_NAME } from '../domain/roster.ts'
import { readRoles } from './roster-people.server.ts'
import {
  rosterEnrolmentRoles,
  rosterPersonRoles,
  rosterRoles,
  type RosterRolesRow,
} from './schema.generated.ts'

/** The roles of the newsroom as an administrator keeps them (`17a`), in the web's order. */

/** Another role has the name already, whatever its case and diacritics; `name` as it stands there. */
type SameName = { kind: 'same-name'; name: string }

/** `sharedWith` is the first other role under the same heading, `null` when the heading is its own. */
type Written = { sharedWith: string | null }

export type AddRoleOutcome = SameName | (Written & { id: string; kind: 'added' })

/** What _Upravit roli_ came to (`17c`); everything but `saved` wrote nothing. */
export type EditRoleOutcome =
  | SameName
  | { kind: 'gone' }
  /** Somebody else changed it since the form was drawn; `role` as it stands now. */
  | { kind: 'changed-meanwhile'; role: CheckedRole }
  | (Written & { kind: 'saved' })

/** What _Odebrat roli_ came to (`17d`); `held` when somebody has the role, in the newsroom or not. */
export type RemoveRoleOutcome =
  | { kind: 'gone' }
  | { kind: 'held' }
  | { kind: 'removed'; name: string }

export type RosterRoleStore = {
  /** A new role, after all the others. */
  add(role: CheckedRole): Promise<AddRoleOutcome>
  /** The role as the form sent it, while it is still as the form showed it. */
  edit(input: { id: string; role: CheckedRole; seen: CheckedRole }): Promise<EditRoleOutcome>
  /**
   * Removes a role nobody has. An enrolment that chose it once loses it too: sent again, it is
   * answered without the role.
   */
  remove(id: string): Promise<RemoveRoleOutcome>
}

export function createRosterRoleStore(database: Database): RosterRoleStore {
  let write = <T>(run: (transaction: Database) => Promise<T>): Promise<T> =>
    oneAtATime(database, () => database.transaction(run))

  return {
    add({ name, webLabel }) {
      return write(async (transaction) => {
        let roles = await readRoles(transaction)
        let same = roles.find((role) => isSameRoleName(role.name, name))
        if (same !== undefined) return { kind: 'same-name', name: same.name }
        let id = newRowId()
        await transaction.create(rosterRoles, {
          id,
          is_preselected_for_articles: false,
          name,
          position: Math.max(0, ...roles.map(({ position }) => position)) + 1,
          web_label: webLabel,
        })
        await markArticleRole(transaction)
        return { id, kind: 'added', sharedWith: sharingLabel(roles, webLabel) }
      })
    },

    edit({ id, role: { name, webLabel }, seen }) {
      return write(async (transaction) => {
        let roles = await readRoles(transaction)
        let row = roles.find((role) => role.id === id)
        if (row === undefined) return { kind: 'gone' }
        if (row.name !== seen.name || row.web_label !== seen.webLabel) {
          return { kind: 'changed-meanwhile', role: { name: row.name, webLabel: row.web_label } }
        }
        let others = roles.filter((role) => role.id !== id)
        let same = others.find((role) => isSameRoleName(role.name, name))
        /* Two names that count as one now may both be stored, and each can still be saved as it is. */
        if (same !== undefined && name !== row.name) return { kind: 'same-name', name: same.name }
        await transaction.update(rosterRoles, id, { name, web_label: webLabel })
        await markArticleRole(transaction)
        return {
          kind: 'saved',
          sharedWith: webLabel === row.web_label ? null : sharingLabel(others, webLabel),
        }
      })
    },

    remove(id) {
      return write(async (transaction) => {
        let row = await transaction.find(rosterRoles, id)
        if (row === null) return { kind: 'gone' }
        let holders = await transaction.count(rosterPersonRoles, { where: { role_id: id } })
        if (holders > 0) return { kind: 'held' }
        await transaction.deleteMany(rosterEnrolmentRoles, { where: { role_id: id } })
        await transaction.delete(rosterRoles, id)
        return { kind: 'removed', name: row.name }
      })
    },
  }
}

function sharingLabel(roles: readonly RosterRolesRow[], webLabel: string): string | null {
  return roles.find((role) => role.web_label === webLabel)?.name ?? null
}

/**
 * Marks the writer's role as the one filled in for whoever sent an article, while no role has the
 * mark (`16p`): in a database that starts without roles, or once the marked one was removed. A role
 * that has it keeps it under any name.
 */
export async function markArticleRole(transaction: Database): Promise<void> {
  let roles = await readRoles(transaction)
  if (roles.some((role) => role.is_preselected_for_articles)) return
  let writer = roles.find((role) => isSameRoleName(role.name, WRITER_ROLE_NAME))
  if (writer === undefined) return
  await transaction.update(rosterRoles, writer.id, { is_preselected_for_articles: true })
}
