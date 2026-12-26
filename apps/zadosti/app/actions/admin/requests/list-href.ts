import { routes } from '../../../routes.ts'
import type { ListedState } from './request-status.tsx'

/** Names the request a person comes back from, whose row gets the focus (`24c`). */
export const FROM_PARAMETER = 'from'

/**
 * The address of one page of one tab of one kind's queue (`20b`, `20x`, `24c`).
 *
 * @param list.from The ID of the request the person comes back from, when they do.
 * @param list.kind The kind's ID, always named, so a link opens the same queue for everybody.
 * @param list.page The page from 1, the first one by default, which has no parameter.
 * @param list.state The tab: _Čeká_ is the queue's own address, the others name their state.
 */
export function listHref({
  from,
  kind,
  page = 1,
  state,
}: {
  from?: string
  kind: string
  page?: number
  state: ListedState
}): string {
  let query = new URLSearchParams({ kind })
  if (state !== 'waiting') query.set('state', state)
  if (page > 1) query.set('page', String(page))
  if (from !== undefined) query.set(FROM_PARAMETER, from)
  return `${routes.admin.requests.index.href()}?${query}`
}
