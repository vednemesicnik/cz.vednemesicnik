import { Renderer } from 'remix/middleware/render'
import type { Middleware } from 'remix/router'
import type { RemixNode } from 'remix/component'
import { requestAssets } from '@vednemesicnik/server-kit/assets.server.ts'
import { ErrorPage, type PageFailure } from '@vednemesicnik/ui/error-page/component.tsx'

import { isRepositoryError } from '../data/invoice-repository.ts'
import { errorWay } from '../error-way.ts'

/**
 * Says a rule that refused a sent form, where the screen did not say it itself: every rule of the
 * store throws a `RepositoryError` with a Czech sentence for whoever is at the screen, and the
 * error page (`13b`) says it. A screen that can put the sentence beside the field it is about
 * catches its own, so nothing the person wrote is lost.
 *
 * Drawn here rather than left to the kit's `answerWithErrorPages()` as a bare 422, because the
 * page change of a form sent within the page shows only a page the app drew itself.
 */
export function catchProblems(): Middleware {
  return async (context, next) => {
    try {
      return await next()
    } catch (error) {
      if (!isRepositoryError(error)) throw error

      /* Through the key rather than `context.render`, since the middleware wraps every controller
         and knows the context of none. */
      let render = context.get(Renderer) as (node: RemixNode, init?: ResponseInit) => Response
      let failure: PageFailure = {
        isWrite: context.method !== 'GET',
        refusal: error.message,
        status: 422,
        url: context.url,
      }

      return render(
        <ErrorPage
          appName="Fakturace"
          assets={requestAssets()}
          failure={failure}
          wayOn={errorWay(failure, context.request)}
        />,
        { status: 422 },
      )
    }
  }
}
