import type { Session } from 'remix/session'

const SESSION_KEY = 'rosterChanged'

/**
 * What a change leaves for the list it redirects to (`16y`): whose row is on the tint of a change
 * and whose name has the focus, the same person unless they left the list. With `focusedId` `null`
 * or no longer on the page, the focus is on the page's heading.
 */
export type PersonMark = { changedId: string | null; focusedId: string | null }

export function flashPersonMark(session: Session | undefined, mark: PersonMark): void {
  session?.flash(SESSION_KEY, mark)
}

/** Taken once, so the next load draws neither. */
export function takePersonMark(session: Session | undefined): PersonMark | null {
  let value = session?.get(SESSION_KEY) as PersonMark | undefined
  if (value === undefined) return null
  session?.unset(SESSION_KEY)
  return value
}
