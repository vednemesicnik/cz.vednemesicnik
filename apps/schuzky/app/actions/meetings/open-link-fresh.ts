import { Session } from 'remix/session'

import type { PageContext } from './page-context.ts'

/*
 * The meeting whose open link was just created, turned on or issued, so the page it redirects to
 * tints the block and focuses _Kopírovat_ until the next load (`17b`). By key, and taken once.
 */
const OPEN_LINK_FRESH_SESSION_KEY = 'openLinkFresh'

export function flashOpenLinkFresh(context: PageContext, key: string): void {
  ;(context.get(Session) as Session).flash(OPEN_LINK_FRESH_SESSION_KEY, key)
}

export function takeOpenLinkFresh(context: PageContext, key: string): boolean {
  let session = context.get(Session) as Session
  let value: unknown = session.get(OPEN_LINK_FRESH_SESSION_KEY)
  if (value === undefined) return false
  session.unset(OPEN_LINK_FRESH_SESSION_KEY)
  return value === key
}
