import { pageNumberOf } from '@vednemesicnik/server-kit/page-number.ts'

import { LISTED_STATES } from '../../../domain/request-state.ts'
import { routes } from '../../../routes.ts'
import { listHref } from './list-href.ts'
import type { ListedState } from './request-status.tsx'

/** Where in its queue a request was opened: the state filter and the page from 1 (`24c`). */
export type QueueView = { page: number; state: ListedState }

/** A request on its page, with the way back its address carries; `null` from an e-mail or Portál. */
export type OpenedRequest = { id: string; view: QueueView | null }

/**
 * The view the address of a request, of a dialog over it or of its action carries. The list always
 * names the state there, so an address without a known one was not opened from the list.
 */
export function queueViewOf({ url }: { url: URL }): QueueView | null {
  let sent = url.searchParams.get('state')
  let state = LISTED_STATES.find((each) => each === sent)
  if (state === undefined) return null
  return { page: pageNumberOf(url.searchParams.get('page')) ?? 1, state }
}

/** The view as query parameters, also for a `GET` form, which drops those of its `action`. */
export function viewParameters(view: QueueView | null): Record<string, string> {
  if (view === null) return {}
  return view.page > 1 ? { page: String(view.page), state: view.state } : { state: view.state }
}

/** An address of the request, its own by default, that keeps the way back to the queue. */
export function requestHref(
  { id, view }: OpenedRequest,
  route: { href(parameters: { id: string }): string } = routes.admin.requests.show,
): string {
  let query = new URLSearchParams(viewParameters(view))
  return query.size === 0 ? route.href({ id }) : `${route.href({ id })}?${query}`
}

/**
 * The way back from a request (`24c`): to the filter and the page it was opened from, with the
 * focus on it, or to the first page of the filter it is in.
 */
export function wayBackHref(
  { id, view }: OpenedRequest,
  { kind, state }: { kind: string; state: ListedState },
): string {
  return view === null ? listHref({ kind, state }) : listHref({ ...view, from: id, kind })
}
