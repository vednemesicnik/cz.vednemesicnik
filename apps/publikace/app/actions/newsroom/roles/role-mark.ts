import type { Session } from 'remix/session'

const SESSION_KEY = 'rolesChanged'

/** By which button a role was to move, or a drag, and whether it did (`17b`). */
export type RoleMove = { by: 'down' | 'drag' | 'up'; isDone: boolean }

/**
 * What a change leaves for the list it redirects to: the role's row on the tint of a change and in
 * focus, or `id` `null` for a role that is gone, with focus on the list's heading (`17c`, `17d`).
 * After a `move` the order mode puts focus where it was, tints the row and says its new place, the
 * last two only when it moved.
 */
export type RoleMark = { id: string | null; move?: RoleMove }

export function flashRoleChanged(session: Session | undefined, id: string | null): void {
  flash(session, { id })
}

export function flashRoleMoved(session: Session | undefined, id: string, move: RoleMove): void {
  flash(session, { id, move })
}

function flash(session: Session | undefined, mark: RoleMark): void {
  session?.flash(SESSION_KEY, mark)
}

/** Taken once, so the next load draws neither. */
export function takeRoleChanged(session: Session | undefined): RoleMark | null {
  let value = session?.get(SESSION_KEY) as RoleMark | undefined
  if (value === undefined) return null
  session?.unset(SESSION_KEY)
  return value
}
