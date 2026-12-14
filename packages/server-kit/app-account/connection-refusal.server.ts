import type { ConnectionRefusal } from './connection.ts'

/**
 * Why the last return from Google was refused, left for the next page. In the session and not in
 * the URL, because it can name the refused address.
 */
const SESSION_KEY = 'accountConnectionRefusal'

type SessionLike = {
  flash(key: string, value: unknown): void
  get(key: string): unknown
  unset(key: string): void
}

export function flashConnectionRefusal(session: SessionLike, refusal: ConnectionRefusal): void {
  session.flash(SESSION_KEY, refusal)
}

/**
 * Takes the refusal the previous request left, once. Called before the page is drawn: the page
 * renders as a stream, and a refusal cleared while drawing could be cleared after the session was
 * already written back, to be shown again.
 */
export function takeConnectionRefusal(session: SessionLike | undefined): ConnectionRefusal | null {
  let value = session?.get(SESSION_KEY)
  if (value === undefined) return null
  session?.unset(SESSION_KEY)
  return isRefusal(value) ? value : null
}

function isRefusal(value: unknown): value is ConnectionRefusal {
  if (typeof value !== 'object' || value === null) return false
  let reason = (value as { reason?: unknown }).reason
  if (reason === 'wrong-account') return typeof (value as { email?: unknown }).email === 'string'
  return reason === 'failed' || reason === 'missing-scope'
}
