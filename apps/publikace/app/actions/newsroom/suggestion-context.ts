import type { Session } from 'remix/session'

import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { NotWaiting, SettledStep, SuggestionStore } from '../../data/suggestions.server.ts'
import { addressTakenToast, notWaitingToast } from '../../domain/suggestion-list.ts'
import { parseStamp, stamp } from '../../domain/time.ts'
import { Suggestions } from '../../middleware/suggestions.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import type { PageContext } from '../issues/render.tsx'
import { backToList } from './page-context.ts'

/** What the actions on a proposal share (`16p`–`16r`, `16t`). */

export function suggestionsOf(context: PageContext): SuggestionStore {
  return context.get(Suggestions) as SuggestionStore
}

/**
 * The contribution that names the proposal in the address, `‹article›-‹position›` or a batch's ID,
 * or `null` for what cannot be one. The person's own address never stands in an address.
 */
export function contributionIdOf(context: { params: { id?: string } }): string | null {
  let id = context.params.id ?? ''
  let [rowId, position, ...rest] = id.split('-')
  if (!isRowId(rowId) || rest.length > 0) return null
  return position === undefined || /^\d{1,3}$/.test(position) ? id : null
}

/** Back to the list with why the proposal is none any more; `isSaving` when something was sent. */
export function backWithoutSuggestion(
  context: PageContext,
  standing: NotWaiting,
  isSaving: boolean,
): Response {
  flashToast(
    context as Parameters<typeof flashToast>[0],
    notWaitingToast(standing, isSaving),
    'error',
  )
  return backToList(context)
}

/** Back to the list from a step that would give a returning person's address to somebody else. */
export function backToReturn(context: PageContext, returning: { name: string }): Response {
  flashToast(
    context as Parameters<typeof flashToast>[0],
    addressTakenToast(returning.name),
    'error',
  )
  return backToList(context)
}

const SETTLED_SESSION_KEY = 'suggestionSettled'

/**
 * The card just dismissed, kept for one load so it stays where it was and the queue does not move
 * under the hand (`16r`).
 */
export function flashSettled(session: Session | undefined, { at, id }: SettledStep): void {
  session?.flash(SETTLED_SESSION_KEY, { at: stamp(at), id })
}

/** Taken once. */
export function takeSettled(session: Session | undefined): SettledStep | null {
  let value = session?.get(SETTLED_SESSION_KEY) as { at?: unknown; id?: unknown } | undefined
  if (value === undefined) return null
  session?.unset(SETTLED_SESSION_KEY)
  let at = typeof value.at === 'string' ? parseStamp(value.at) : null
  return at === null || typeof value.id !== 'string' ? null : { at, id: value.id }
}
