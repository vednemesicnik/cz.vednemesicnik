import { redirect } from 'remix/response/redirect'

import type { RosterRoleStore } from '../../../data/roster-roles.server.ts'
import { type HeldRole, withHolders } from '../../../domain/role-list.ts'
import { RosterRoles } from '../../../middleware/roster.server.ts'
import { routes } from '../../../routes.ts'
import type { PageContext } from '../../issues/render.tsx'
import { rosterOf, sessionOf } from '../page-context.ts'
import { flashRoleChanged, flashRoleMoved, type RoleMove } from './role-mark.ts'

export function roleStoreOf(context: PageContext): RosterRoleStore {
  return context.get(RosterRoles) as RosterRoleStore
}

/** Every role with who has it, in the web's order. */
export async function heldRolesOf(context: PageContext): Promise<HeldRole[]> {
  let roster = rosterOf(context)
  let [roles, people] = await Promise.all([roster.listRoles(), roster.listPeople()])
  return roles.map((role) => withHolders(role, people))
}

/** `/newsroom/roles` with the roles being ordered (`17b`). */
export const ORDER_ROLES_HREF = `${routes.newsroom.roles.index.href()}?order=roles`

export function isOrdering(context: PageContext): boolean {
  return new URL(context.request.url).searchParams.get('order') === 'roles'
}

/** The anchor of a role's row. */
export function roleAnchor(id: string): string {
  return `role-${id}`
}

/** Back to the list, at the role just changed, or at its heading for a role that is gone. */
export function backToRoles(context: PageContext, changedId: string | null): Response {
  flashRoleChanged(sessionOf(context), changedId)
  let href = routes.newsroom.roles.index.href()
  return redirect(changedId === null ? href : `${href}#${roleAnchor(changedId)}`, 303)
}

/**
 * Back to the order mode, at the role that was to move. After a button the address names no row: a
 * page loaded anew would focus it and leave out the `autofocus` of the pressed button.
 */
export function backToOrder(context: PageContext, id: string, move: RoleMove): Response {
  flashRoleMoved(sessionOf(context), id, move)
  let href = ORDER_ROLES_HREF
  return redirect(move.by === 'drag' ? `${href}#${roleAnchor(id)}` : href, 303)
}
