import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'

import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { ROLE_LOST_MESSAGE } from '@vednemesicnik/server-kit/settings-change.server.ts'
import type { RosterEditor } from '../../data/roster-people.server.ts'
import type { RosterStore } from '../../data/roster.server.ts'
import type { Person } from '../../middleware/auth.server.ts'
import { Roster } from '../../middleware/roster.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import type { AppContext } from '../../router.ts'
import type { PageContext } from '../issues/render.tsx'
import { listHref, listViewOf } from './list-address.ts'
import { flashPersonChanged } from './person-mark.ts'

export function rosterOf(context: PageContext): RosterStore {
  return context.get(Roster) as RosterStore
}

export function sessionOf(context: PageContext): Session | undefined {
  return context.get(Session) as Session | undefined
}

/** Whom a change of the roster is written under. */
export function editorOf(person: Person): RosterEditor {
  return { email: person.email, name: person.displayName || null }
}

/** The person's ID from the address, or `null` for what cannot be one. */
export function personIdOf(context: { params: { id?: string } }): string | null {
  let { id } = context.params
  return id !== undefined && isRowId(id) ? id : null
}

/** Back to the list as it was, with the person's row marked, or none for a person who is gone. */
export function backToList(context: PageContext, changedId: string | null): Response {
  flashPersonChanged(sessionOf(context), changedId)
  return redirect(listHref(listViewOf(context)), 303)
}

/** A page of the administrators asked for by another editor-in-chief. */
export function administratorsOnly(): Response {
  return new Response('Forbidden', { status: 403 })
}

/** A change sent by somebody who stopped being an administrator meanwhile. */
export function roleLost(context: PageContext): Response {
  flashToast(context as unknown as AppContext, ROLE_LOST_MESSAGE, 'error')
  return backToList(context, null)
}
