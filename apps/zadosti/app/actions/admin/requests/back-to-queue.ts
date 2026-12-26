import { redirect } from 'remix/response/redirect'
import { flashToast, type PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { placeOfSuccessor } from '@vednemesicnik/server-kit/list-pages.ts'

import type { RequestStore, VerifiedRequest } from '../../../data/requests.server.ts'
import { QUEUE_PAGE_SIZE } from '../../../domain/queue-page-size.ts'
import type { RequestKind } from '../../../domain/request-kinds.ts'
import { listHref } from './list-href.ts'
import { queueViewOf } from './queue-view.ts'
import type { PageContext } from './request-access.tsx'

/**
 * To the queue of a kind whose decided requests are deleted, where the report is the only trace of
 * one that is gone: the page it was opened from (`24c`), the first one without any.
 *
 * @param options.nextId The request in its place now, which gets the focus.
 */
export function backToQueue(
  context: PageContext,
  { kind, nextId = null, toast }: { kind: RequestKind; nextId?: string | null; toast: PageToast },
): Response {
  flashToast(context, toast)
  let view = queueViewOf(context)
  let href =
    view === null
      ? listHref({ kind: kind.id, state: 'waiting' })
      : listHref({
          from: nextId ?? undefined,
          kind: kind.id,
          page: view.page,
          state: 'waiting',
        })
  return redirect(href, 303)
}

/** Which waiting request stands where a deleted one stood (`24c`), `null` in an empty queue. */
export async function nextWaitingId(
  requests: Pick<RequestStore, 'listByState'>,
  { kind, verifiedAt }: Pick<VerifiedRequest, 'kind' | 'verifiedAt'>,
): Promise<string | null> {
  let waiting = await requests.listByState(kind, 'waiting')
  let isAfter = (each: { verifiedAt: Temporal.Instant }) =>
    Temporal.Instant.compare(each.verifiedAt, verifiedAt) >= 0
  return placeOfSuccessor(waiting, isAfter, QUEUE_PAGE_SIZE)?.id ?? null
}
