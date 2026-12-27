import { Session } from 'remix/session'

/*
 * Which card somebody just dragged on a board, left in the session for the page the redirect leads
 * to, which marks the card as changed (`12d`) and reads it once.
 */

const MOVED_SESSION_KEY = 'moved-task'

/* The session is read back by its key from any context, whatever its params. */
type WithSession = { get(key: unknown): unknown }

export function flashMovedTask(context: WithSession, taskId: string): void {
  let session = context.get(Session) as Session
  session.flash(MOVED_SESSION_KEY, taskId)
}

/** The `id` of the task the request before this page's dragged, or `null`. */
export function takeMovedTask(context: WithSession): string | null {
  let session = context.get(Session) as Session
  let moved: unknown = session.get(MOVED_SESSION_KEY)
  if (moved === undefined) return null
  session.unset(MOVED_SESSION_KEY)
  return typeof moved === 'string' ? moved : null
}
