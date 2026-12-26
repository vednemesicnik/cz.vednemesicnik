import {
  type ListPage,
  listPage,
  placeOf,
  placeOfSuccessor,
} from '@vednemesicnik/server-kit/list-pages.ts'
import { pageNumberOf } from '@vednemesicnik/server-kit/page-number.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { RequestStore } from '../../../data/requests.server.ts'
import { QUEUE_PAGE_SIZE } from '../../../domain/queue-page-size.ts'
import { FROM_PARAMETER } from './list-href.ts'
import type { QueueView } from './queue-view.ts'
import type { ListedState } from './request-status.tsx'

/** One page of a queue, with what its rows and its page numbers are addressed by. */
export type QueuePage<Item> = Pick<ListPage<Item>, 'pages' | 'shown'> & {
  /** The request the person came back from, or the one in its place; `null` without any. */
  focusedId: string | null
  view: QueueView
}

/**
 * The page of a queue its address asks for (`24c`). A page that is gone opens the last one, and
 * what is no page the first. `?from=` opens the page where that request stands now; when it has
 * left the waiting ones, the page of the request in its place.
 *
 * @param list.listed Every request of the kind in the state, in the queue's order.
 * @param list.sinceOf Since when a waiting request has waited, which is the order they stand in.
 */
export async function queuePage<Item extends { id: string }>(
  { url }: { url: URL },
  requests: Pick<RequestStore, 'findVerified'>,
  list: {
    kind: string
    listed: readonly Item[]
    sinceOf: (item: Item) => Temporal.Instant
    state: ListedState
  },
): Promise<QueuePage<Item>> {
  let { kind, listed, sinceOf, state } = list

  async function placeOfOpened() {
    let from = url.searchParams.get(FROM_PARAMETER)
    if (from === null || !isRowId(from)) return null
    let place = placeOf(listed, from, QUEUE_PAGE_SIZE)
    if (place !== null || state !== 'waiting') return place
    let left = await requests.findVerified(from)
    /* An address may name a request of a kind the person does not decide. */
    if (left === null || left.kind !== kind) return null
    let isAfter = (item: Item) => Temporal.Instant.compare(sinceOf(item), left.verifiedAt) >= 0
    return placeOfSuccessor(listed, isAfter, QUEUE_PAGE_SIZE)
  }

  let place = await placeOfOpened()
  let asked = place?.page ?? pageNumberOf(url.searchParams.get('page')) ?? 1
  let { page, pages, shown } = listPage(listed, asked, QUEUE_PAGE_SIZE)
  return { focusedId: place?.id ?? null, pages, shown, view: { page, state } }
}
