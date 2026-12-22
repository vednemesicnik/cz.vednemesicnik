import type { Session } from 'remix/session'

const SESSION_KEY = 'rosterChanged'

/**
 * What a change leaves for the list it redirects to: the person's row on the tint of a change, or
 * `null` for a person who is gone, and focus on the page's heading either way (`16f`, `16h`).
 */
export type PersonMark = { id: string | null }

export function flashPersonChanged(session: Session | undefined, id: string | null): void {
  session?.flash(SESSION_KEY, { id })
}

/** Taken once, so the next load draws neither. */
export function takePersonChanged(session: Session | undefined): PersonMark | null {
  let value = session?.get(SESSION_KEY) as PersonMark | undefined
  if (value === undefined) return null
  session?.unset(SESSION_KEY)
  return value
}
