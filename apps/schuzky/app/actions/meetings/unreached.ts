import { Session } from 'remix/session'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { PageContext } from './page-context.ts'

/*
 * The e-mails about changed dates that did not leave, by their notices' ids, for the page their write
 * redirects to; the addresses are read from the database, never kept in the session. The organiser
 * is there when they leave, and a reminder reaches the people later, so once is enough (`14o`).
 */
const UNREACHED_SESSION_KEY = 'unreached'

export function flashUnreached(
  context: PageContext,
  key: string,
  noticeIds: readonly string[],
): void {
  if (noticeIds.length === 0) return
  let session = context.get(Session) as Session
  session.flash(UNREACHED_SESSION_KEY, { meetingKey: key, noticeIds })
}

export function takeUnreached(context: PageContext, key: string): string[] | null {
  let session = context.get(Session) as Session
  let value: unknown = session.get(UNREACHED_SESSION_KEY)
  if (value !== undefined) session.unset(UNREACHED_SESSION_KEY)
  if (typeof value !== 'object' || value === null) return null
  let { meetingKey, noticeIds } = value as Record<string, unknown>
  if (meetingKey !== key || !Array.isArray(noticeIds)) return null
  return noticeIds.filter((id) => isRowId(id))
}
