import type { Session } from 'remix/session'

const SESSION_KEY = 'rolesChanged'

/**
 * What a change leaves for the list it redirects to: the role's row on the tint of a change and in
 * focus, or `id` `null` for a role that is gone, with focus on the list's heading (`17c`, `17d`).
 */
export type RoleMark = { id: string | null }

export function flashRoleChanged(session: Session | undefined, id: string | null): void {
  session?.flash(SESSION_KEY, { id } satisfies RoleMark)
}

/** Taken once, so the next load draws neither. */
export function takeRoleChanged(session: Session | undefined): RoleMark | null {
  let value = session?.get(SESSION_KEY) as RoleMark | undefined
  if (value === undefined) return null
  session?.unset(SESSION_KEY)
  return value
}
