import { Session } from 'remix/session'

import type { PageContext } from './page-context.ts'

/** The session key of the address _Poslat odkaz znovu_ took, for the card after the redirect. */
export const LINK_SENT_SESSION_KEY = 'linkSent'

/** The address and the meeting the card after _Poslat odkaz znovu_ is for, read once. */
export function takeLinkSent(context: PageContext, key: string): string | null {
  let session = context.get(Session) as Session
  let flashed: unknown = session.get(LINK_SENT_SESSION_KEY)
  if (flashed !== undefined) session.unset(LINK_SENT_SESSION_KEY)
  if (typeof flashed !== 'object' || flashed === null) return null
  let { email, meetingKey } = flashed as Record<string, unknown>
  return meetingKey === key && typeof email === 'string' ? email : null
}
