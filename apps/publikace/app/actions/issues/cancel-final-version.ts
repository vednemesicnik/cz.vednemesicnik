import { redirect } from 'remix/response/redirect'

import { articleState } from '../../domain/article.ts'
import { restoredToast, revisedRestoredToast } from '../../domain/final-version-replacement.ts'
import {
  CANCEL_FINAL_FAILED_TOAST,
  cancelFinalRefusalToast,
  FINAL_CANCELLED_TOAST,
} from '../../domain/proofreading-queue.ts'
import { now, parseStamp } from '../../domain/time.ts'
import { cancelFinalVersion } from '../../drive/final-version.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { detailHref, filterOf } from './detail-href.ts'
import { editorAction } from './editor-action.ts'
import { articleOf } from './find-article.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { flashRace } from './race-toast.ts'
import { issuesOf } from './render.tsx'

/*
 * `12q`: _Zrušit finální verzi_ from the row's „⋯“, of the marking the row showed
 * (`?marked=`), while no run of the job has taken a clause. Without a _Vrátit_, as in the
 * queue: marking again goes through the dialog (`15g`).
 */
export const cancelFinalVersionAction = editorAction(
  routes.issues.cancelFinalVersion,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    let article = issue === null ? null : await articleOf(context, issue, context.params.id)
    let markedAt = parseStamp(context.url.searchParams.get('marked'))
    if (issue === null || article === null || markedAt === null) return notFound()
    let back = () => redirect(detailHref(issue, filterOf(context)), 303)
    let outcome = await cancelFinalVersion(articlesOf(context).artworks, {
      id: article.id,
      markedAt,
    })
    if (outcome.kind === 'done') {
      /* A new version gives way to the one it replaced, not to the proofreading (`12s`); one
       every author agreed to comes back with its consents (`12q`). */
      let restored = outcome.restored
      let after = restored === null ? null : await articleOf(context, issue, context.params.id)
      flashToast(
        context,
        restored === null
          ? FINAL_CANCELLED_TOAST
          : after !== null && articleState(after) === 'revised'
            ? revisedRestoredToast(restored, now())
            : restoredToast(restored, now()),
      )
      return back()
    }
    if (outcome.kind === 'unavailable') {
      flashToast(context, CANCEL_FINAL_FAILED_TOAST, 'error')
      return back()
    }
    if (outcome.refusal.kind === 'gone') return notFound()
    flashRace(context, cancelFinalRefusalToast(outcome.refusal, now()))
    return back()
  },
)
