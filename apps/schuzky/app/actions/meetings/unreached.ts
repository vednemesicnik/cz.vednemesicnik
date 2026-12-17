import { Session } from 'remix/session'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { PageContext } from './page-context.ts'
import type { UnreachedAbout } from './unreached-text.ts'

/*
 * The e-mails about changed dates or a cancellation that did not leave, by their notices' ids, for
 * the page their write redirects to; the addresses are read from the database, never kept in the
 * session.
 */
const UNREACHED_SESSION_KEY = 'unreached'

type Unreached = { about: UnreachedAbout; noticeIds: string[] }

export function flashUnreached(
  context: PageContext,
  key: string,
  { about, noticeIds }: Unreached,
): void {
  if (noticeIds.length === 0) return
  let session = context.get(Session) as Session
  session.flash(UNREACHED_SESSION_KEY, { about, meetingKey: key, noticeIds })
}

export function takeUnreached(context: PageContext, key: string): Unreached | null {
  let session = context.get(Session) as Session
  let value: unknown = session.get(UNREACHED_SESSION_KEY)
  if (value !== undefined) session.unset(UNREACHED_SESSION_KEY)
  if (typeof value !== 'object' || value === null) return null
  let { about, meetingKey, noticeIds } = value as Record<string, unknown>
  if (meetingKey !== key || !Array.isArray(noticeIds)) return null
  if (about !== 'cancellation' && about !== 'dates-changed') return null
  return { about, noticeIds: noticeIds.filter((id) => isRowId(id)) }
}
