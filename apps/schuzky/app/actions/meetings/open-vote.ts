import { Session } from 'remix/session'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { PageContext } from './page-context.ts'

/**
 * The last send of the open link's form in this browser: the meeting, its pending row (`null`
 * when the honeypot caught the send, which answers as sent and records nothing), the address
 * typed, and whether the form now drawn came from _Zadat jinou adresu_, whose send replaces that
 * row. Kept, not flashed, so _Poslat znovu_ and _Zadat jinou adresu_ find the row without an id in
 * the form; nobody can make the app resend another browser's.
 */
export const OPEN_VOTE_SESSION_KEY = 'openVote'

/** Which page the form's `GET` draws once after a send: `17e`'s card or the filled form. */
const OPEN_VOTE_VIEW_SESSION_KEY = 'openVoteView'

type OpenVote = {
  email: string
  isEditing: boolean
  meetingKey: string
  pendingId: string | null
}

export function openVoteOf(context: PageContext, meetingKey: string): OpenVote | null {
  let value: unknown = (context.get(Session) as Session).get(OPEN_VOTE_SESSION_KEY)
  if (typeof value !== 'object' || value === null) return null
  let { email, isEditing, meetingKey: key, pendingId } = value as Record<string, unknown>
  if (key !== meetingKey || typeof email !== 'string') return null
  return {
    email,
    isEditing: isEditing === true,
    meetingKey,
    pendingId: isRowId(pendingId) ? pendingId : null,
  }
}

export function keepOpenVote(context: PageContext, vote: OpenVote, view: 'edit' | 'sent'): void {
  let session = context.get(Session) as Session
  session.set(OPEN_VOTE_SESSION_KEY, vote)
  session.flash(OPEN_VOTE_VIEW_SESSION_KEY, view)
}

export function takeOpenVoteView(context: PageContext): 'edit' | 'sent' | null {
  let session = context.get(Session) as Session
  let value: unknown = session.get(OPEN_VOTE_VIEW_SESSION_KEY)
  if (value !== undefined) session.unset(OPEN_VOTE_VIEW_SESSION_KEY)
  return value === 'edit' || value === 'sent' ? value : null
}
