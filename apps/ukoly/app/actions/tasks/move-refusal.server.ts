import { Session } from 'remix/session'

/*
 * That a move of a task was refused, left in the session for the task's page the redirect leads to,
 * which says why (`13g`) and is read once.
 */

const REFUSED_SESSION_KEY = 'refused-task'

/* The session is read back by its key from any context, whatever its params. */
type WithSession = { get(key: unknown): unknown }

export function flashRefusal(context: WithSession, taskId: string): void {
  let session = context.get(Session) as Session
  session.flash(REFUSED_SESSION_KEY, taskId)
}

/** Whether the request before this page's asked for a move of this task that was refused. */
export function takeRefusal(context: WithSession, taskId: string): boolean {
  let session = context.get(Session) as Session
  let refused: unknown = session.get(REFUSED_SESSION_KEY)
  if (refused !== undefined) session.unset(REFUSED_SESSION_KEY)
  return refused === taskId
}
