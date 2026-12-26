import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { RequestContext } from 'remix/router'

import type { RequestStore, VerifiedRequest } from '../../../data/requests.server.ts'
import { kindById, type RequestKind } from '../../../domain/request-kinds.ts'
import type { SignedInPerson } from '../../../middleware/auth.server.ts'
import type { AppContext } from '../../../router.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { retryHref } from '../../../ui/retry-href.ts'
import { adminFrame } from '../admin-frame.ts'
import { UnsurePage } from '../unsure-page.tsx'
import { queueViewOf, requestHref } from './queue-view.ts'
import { goneKindsOf, GonePage } from './gone-page.tsx'

/** What a page of a signed-in person draws with, whatever its route's params. */
export type PageContext = Pick<AppContext, 'render' | 'url'> &
  Pick<RequestContext, 'get'> & {
    auth: { identity: SignedInPerson }
  }

/** A request the person decides, with its kind. */
export type AllowedRequest = { id: string; kind: RequestKind; request: VerifiedRequest }

export type RequestAccess = {
  /**
   * The request at the address when the person decides its kind. Answers a response instead:
   * `notFound` for no request and for a kind they do not decide, and the strip of `20y`, with
   * nothing of the request, for a kind whose group could not be asked.
   */
  allowedRequest(
    context: PageContext,
    param: string | undefined,
  ): Promise<AllowedRequest | Response>
  frameOf(context: PageContext): Promise<AdminFrame>
  /**
   * 404 for a request's address. Whoever decides a kind whose requests get deleted gets the page of `21e`,
   * since the request a notice led to may have been deleted; it is the same for a request of a
   * kind they do not decide, so it does not tell that there is one.
   */
  notFound(context: PageContext): Promise<Response> | Response
}

/** The one way the actions of a request read who may open it (`app/auth/access.server.ts`). */
export function createRequestAccess(dependencies: {
  kinds: readonly RequestKind[]
  requests: Pick<RequestStore, 'findVerified' | 'waitingCounts'>
}): RequestAccess {
  let { kinds, requests } = dependencies

  function frameOf(context: PageContext) {
    return adminFrame(context, { kinds, requests })
  }

  function notFound(context: PageContext): Promise<Response> | Response {
    let { access } = context.auth.identity
    let kindIds = goneKindsOf((id) => access.kinds.get(id) === 'decides')
    if (kindIds.length === 0) return new Response('Not Found', { status: 404 })
    /* With a second queue the address may have come from either, and the page does not tell. */
    let isOnlyQueue = [...access.kinds.values()].filter((each) => each !== 'not').length === 1
    let view = isOnlyQueue ? queueViewOf(context) : null
    return context.render(<GonePage kindIds={kindIds} view={view} />, { status: 404 })
  }

  return {
    async allowedRequest(context, param) {
      let id = isRowId(param) ? param : null
      let request = id === null ? null : await requests.findVerified(id)
      if (id === null || request === null) return notFound(context)
      let kind = kindById(kinds, request.kind)
      let standing = kind === null ? 'not' : context.auth.identity.access.kinds.get(kind.id)
      if (kind !== null && standing === 'unknown') {
        /* An action answers with this page too, and only the request's page is there to open again. */
        let pageHref = requestHref({ id, view: queueViewOf(context) })
        return context.render(
          <UnsurePage
            about="request"
            active="none"
            frame={{
              ...(await frameOf(context)),
              retryHref: retryHref(new URL(pageHref, context.url)),
            }}
            pageHref={pageHref}
            title="Žádost"
          />,
        )
      }
      if (kind === null || standing !== 'decides') return notFound(context)
      return { id, kind, request }
    },
    frameOf,
    notFound,
  }
}
