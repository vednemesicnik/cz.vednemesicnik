import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'

import type { ListPlace } from '@vednemesicnik/server-kit/list-pages.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { ROLE_LOST_MESSAGE } from '@vednemesicnik/server-kit/settings-change.server.ts'
import type { RosterEditor } from '../../data/roster-people.server.ts'
import type { RosterStore } from '../../data/roster.server.ts'
import { placeOfNextPerson, placeOfPerson } from '../../domain/roster-return.ts'
import { listedPeople, type RosterPerson } from '../../domain/roster.ts'
import type { Person } from '../../middleware/auth.server.ts'
import { Roster } from '../../middleware/roster.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import type { AppContext } from '../../router.ts'
import type { PageContext } from '../issues/render.tsx'
import { listHref, listViewOf } from './list-address.ts'
import { flashPersonMark } from './person-mark.ts'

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

/** Back to the list as it was, with the focus on its heading: the step is about nobody on it. */
export function backToList(context: PageContext): Response {
  flashPersonMark(sessionOf(context), { changedId: null, focusedId: null })
  return redirect(listHref(listViewOf(context)), 303)
}

/**
 * Back to the list at a person who may have left it by the change (`16y`): at them, on the page
 * they stand on now, otherwise at whoever took their place. `name` is the one they were listed
 * under before the change, which says where that place is.
 */
export async function backToPerson(
  context: PageContext,
  { id, name }: Pick<RosterPerson, 'id' | 'name'>,
): Promise<Response> {
  let listed = await listedOf(context)
  let place = placeOfPerson(listed, id)
  return place === null
    ? backToPlace(context, placeOfNextPerson(listed, { id, name }), null)
    : backToPlace(context, place, id)
}

/** Back to the list at a person just added, or as it was when it does not show them (`16y`). */
export async function backToAdded(context: PageContext, id: string): Promise<Response> {
  let place = placeOfPerson(await listedOf(context), id)
  return place === null ? backToList(context) : backToPlace(context, place, id)
}

async function listedOf(context: PageContext): Promise<RosterPerson[]> {
  return listedPeople(await rosterOf(context).listPeople(), listViewOf(context))
}

function backToPlace(
  context: PageContext,
  place: ListPlace | null,
  changedId: string | null,
): Response {
  flashPersonMark(sessionOf(context), { changedId, focusedId: place?.id ?? null })
  return redirect(listHref({ ...listViewOf(context), page: place?.page ?? 1 }), 303)
}

/** A page of the administrators asked for by another editor-in-chief. */
export function administratorsOnly(): Response {
  return new Response('Forbidden', { status: 403 })
}

/** A change sent by somebody who stopped being an administrator meanwhile. */
export function roleLost(context: PageContext): Response {
  flashToast(context as unknown as AppContext, ROLE_LOST_MESSAGE, 'error')
  return backToList(context)
}
