import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { RequestStore, VerifiedRequest } from '../../../data/requests.server.ts'
import { DONATION_KIND, kindById, type RequestKind } from '../../../domain/request-kinds.ts'
import type { SignedInPerson } from '../../../middleware/auth.server.ts'
import type { AppContext } from '../../../router.ts'
import { routes } from '../../../routes.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { retryHref } from '../../../ui/retry-href.ts'
import { adminFrame } from '../admin-frame.ts'
import { GonePage } from '../donations/gone-page.tsx'
import { UnsurePage } from '../unsure-page.tsx'

/** What a page of a signed-in person draws with, whatever its route's params. */
export type PageContext = Pick<AppContext, 'get' | 'render' | 'url'> & {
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
   * 404 for a request's address. Whoever decides donations gets the page of `21e`, since a
   * colleague may have deleted the request the notice led to; it is the same for a request of
   * another kind, so it does not tell that there is one.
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
    return context.auth.identity.access.kinds.get(DONATION_KIND.id) === 'decides'
      ? context.render(<GonePage />, { status: 404 })
      : new Response('Not Found', { status: 404 })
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
        let pageHref = routes.admin.requests.show.href({ id })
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
