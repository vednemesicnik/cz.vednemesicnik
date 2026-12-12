import { redirect } from 'remix/response/redirect'

import type { ListedBatch } from '../../data/artworks.server.ts'
import { missingFoldersHeading } from '../../domain/article-folders.ts'
import {
  canDiscardBatch,
  DISCARD_APPROVED_TOAST,
  DISCARD_VERIFIED_TOAST,
  discardedToast,
  isRequestSent,
} from '../../domain/artwork.ts'
import type { Issue } from '../../domain/issue.ts'
import { discardBatch, holderOf } from '../../drive/artworks-setup.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { detailHref, filterOf } from './detail-href.ts'
import type { DiscardView } from './detail-page.tsx'
import { editorAction } from './editor-action.ts'
import { batchOf } from './find-batch.ts'
import { subfolderUrls } from './missing-folders-view.ts'
import { notFound } from './not-found.ts'
import { articlesOf, formText } from './page-context.ts'
import { renderDetail } from './render-detail.tsx'
import { IN_THE_WAY, issuesOf, type PageContext } from './render.tsx'

/** The question _Zahodit dávku_ over the detail, keeping the artworks' filter (`12o`). */
function discardingView(context: PageContext, issue: Issue, batch: ListedBatch): DiscardView {
  let filter = filterOf(context)
  return {
    action: `${routes.issues.discardBatch.href({ id: String(batch.id), name: issue.name })}${filter === 'all' ? '' : `?artworks=${filter}`}`,
    cancelHref: detailHref(issue, filter),
    count: batch.artworks.length,
    email: batch.providerEmail,
    holder: { kind: batch.holder.kind, name: batch.holder.name },
    isRequestSent: isRequestSent(batch),
  }
}

export const askDiscardBatchAction = editorAction(
  routes.issues.askDiscardBatch,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    let batch = issue === null ? null : await batchOf(context, issue, context.params.id)
    if (issue === null || batch === null || issue.closedAt !== null) return notFound()
    /* An approved batch, or one whose consent was recorded, goes back to the table. */
    if (!canDiscardBatch(batch)) return redirect(detailHref(issue, filterOf(context)), 303)
    return renderDetail(context, issue, { discarding: discardingView(context, issue, batch) })
  },
)

export const discardBatchAction = editorAction(routes.issues.discardBatch, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  let batch = issue === null ? null : await batchOf(context, issue, context.params.id)
  if (issue === null || batch === null) return notFound()
  let back = () => redirect(detailHref(issue, filterOf(context)), 303)
  let wasSent = formText(context, 'wasSent') === 'true'
  let outcome = await discardBatch(articlesOf(context).artworks, batch.id, wasSent)
  switch (outcome.kind) {
    case 'discarded':
      flashToast(context, discardedToast(outcome.batch.artworks.length))
      return back()
    /* The job or another editor got there first: nothing went to the bin (`12o`). */
    case 'approved':
      flashToast(context, DISCARD_APPROVED_TOAST)
      return back()
    case 'verified':
      flashToast(context, DISCARD_VERIFIED_TOAST)
      return back()
    /* A folder went missing while the dialog was open: it stays open and says which. */
    case 'folder-gone': {
      let holder = await holderOf(articlesOf(context).artworks, batch)
      let urls = holder === null ? {} : subfolderUrls(holder)
      return renderDetail(context, issue, {
        discarding: {
          ...discardingView(context, issue, batch),
          folderGone: {
            heading: missingFoldersHeading(outcome.missing, batch.holder.kind),
            urls,
          },
        },
        status: IN_THE_WAY,
      })
    }
    /* An action with a dialog keeps its error in the dialog (`12o`, `11c`). */
    case 'unavailable':
      return renderDetail(context, issue, {
        discarding: {
          ...discardingView(context, issue, batch),
          refusal: outcome.isPartlyBinned ? 'partly-binned' : 'unavailable',
        },
        status: IN_THE_WAY,
      })
    case 'not-connected':
    case 'disconnected':
      return renderDetail(context, issue, {
        discarding: { ...discardingView(context, issue, batch), refusal: 'disconnected' },
        status: IN_THE_WAY,
      })
    /* The provider's page sent the request while a dialog that did not say so was open:
       nothing to discard, the table now says _U poskytovatele_. Discarded in another tab,
       turned into an error of its archive, or the issue closed meanwhile: the table, or the
       closed issue's Callout, says what holds now (cz.vednemesicnik.publikace#154). */
    case 'already-sent':
    case 'not-discardable':
    case 'closed':
      return back()
    case 'gone':
      return notFound()
  }
})
