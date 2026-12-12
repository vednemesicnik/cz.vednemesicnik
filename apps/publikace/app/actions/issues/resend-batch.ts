import { redirect } from 'remix/response/redirect'

import { RESEND_FOLDER_GONE_TOAST } from '../../domain/article-folders.ts'
import {
  RESEND_DAILY_CAP_TOAST,
  RESEND_DISCONNECTED_TOAST,
  RESEND_PDF_GONE_TOAST,
  RESEND_REFUSED_TOAST,
  RESEND_UNAVAILABLE_TOAST,
  resentToast,
} from '../../domain/artwork.ts'
import { resendBatch } from '../../drive/artworks-setup.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { detailHref, filterOf } from './detail-href.ts'
import { editorAction } from './editor-action.ts'
import { batchOf } from './find-batch.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { issuesOf } from './render.tsx'

/* `12o`: the batch's request again, then back to the same filter with what happened. */
export const resendBatchAction = editorAction(routes.issues.resendBatch, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  let batch = issue === null ? null : await batchOf(context, issue, context.params.id)
  if (issue === null || batch === null) return notFound()
  let back = () => redirect(detailHref(issue, filterOf(context)), 303)
  let outcome = await resendBatch(articlesOf(context).artworks, batch.id)
  switch (outcome.kind) {
    case 'sent':
    case 'already-sent':
      flashToast(context, resentToast(batch.providerEmail))
      return back()
    case 'refused':
      flashToast(context, RESEND_REFUSED_TOAST, 'error')
      return back()
    case 'pdf-gone':
      flashToast(context, RESEND_PDF_GONE_TOAST, 'error')
      return back()
    case 'folder-gone':
      flashToast(context, RESEND_FOLDER_GONE_TOAST, 'error')
      return back()
    case 'daily-cap':
      flashToast(context, RESEND_DAILY_CAP_TOAST, 'error')
      return back()
    case 'disconnected':
    case 'not-connected':
      flashToast(context, RESEND_DISCONNECTED_TOAST, 'error')
      return back()
    case 'unavailable':
      flashToast(context, RESEND_UNAVAILABLE_TOAST, 'error')
      return back()
    case 'closed':
    case 'gone':
      return notFound()
  }
})
