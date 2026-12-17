import { redirect } from 'remix/response/redirect'

import type { Article } from '../../data/articles.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import {
  ARTICLE_REMOVED_TOAST,
  articleForeignFilesCallout,
  canRemoveArticle,
  movedArticleFolderCallout,
  REMOVE_ARTICLE_ARTWORKS_TOAST,
  REMOVE_ARTICLE_DISCONNECTED,
  REMOVE_ARTICLE_UNAVAILABLE,
  removeArticleClosedToast,
  removeArticleDialogText,
  removeArticleTakenToast,
} from '../../domain/article-fixes.ts'
import { articleState } from '../../domain/article.ts'
import { NO_ARTWORKS, totalOf } from '../../domain/artwork.ts'
import type { FixCallout } from '../../domain/issue-fixes.ts'
import { folderUrl, type Issue } from '../../domain/issue.ts'
import { removeArticle } from '../../drive/article-fixes.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import type { ArticleFixView } from './article-fix-dialogs.tsx'
import { articleFixSetupOf } from './article-fix-setup.ts'
import { detailHref, filterOf, withFilter } from './detail-href.ts'
import { editorAction } from './editor-action.ts'
import { articleOf } from './find-article.ts'
import { foreignFilesOf } from './foreign-files.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { renderDetail } from './render-detail.tsx'
import { flashIssueFixed, IN_THE_WAY, issuesOf, type PageContext } from './render.tsx'

/** The dialog of `12z` over the detail, with what it says about the discarded batches. */
async function removeViewOf(
  context: PageContext,
  issue: Issue,
  article: Article,
  callout?: FixCallout,
): Promise<ArticleFixView> {
  let filter = filterOf(context)
  let ids = { id: String(article.id), name: issue.name }
  let discarded = await articlesOf(context).artworks.artworks.discardedOf({ articleId: article.id })
  let state: 'handedOver' | 'writing' =
    articleState(article) === 'handedOver' ? 'handedOver' : 'writing'
  return {
    action: withFilter(routes.issues.removeArticle.href(ids), filter),
    cancelHref: detailHref(issue, filter),
    kind: 'remove',
    paragraphs: removeArticleDialogText(
      article.name,
      state,
      article.missing.article !== null,
      discarded,
    ),
    ...(callout === undefined ? {} : { callout }),
  }
}

/* `12z`: the dialog, while the article can be removed. */
export const askRemoveArticleAction = editorAction(
  routes.issues.askRemoveArticle,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    let article = issue === null ? null : await articleOf(context, issue, context.params.id)
    if (issue === null || article === null) return notFound()
    let counts = await articlesOf(context).artworks.artworks.countsByArticle(issue.id)
    let liveBatches = totalOf(counts.get(article.id) ?? NO_ARTWORKS)
    if (!canRemoveArticle(articleState(article), liveBatches, issue.closedAt === null)) {
      return redirect(detailHref(issue, filterOf(context)), 303)
    }
    return renderDetail(context, issue, { fixing: await removeViewOf(context, issue, article) })
  },
)

/*
 * `12z`: the row and the folder together, or neither. A refusal on Drive the editor can
 * mend stays in the dialog; what changed meanwhile reloads the detail with the reason.
 */
export const removeArticleAction = editorAction(routes.issues.removeArticle, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null) return notFound()
  let filter = filterOf(context)
  let back = () => redirect(detailHref(issue, filter), 303)
  let article = await articleOf(context, issue, context.params.id)
  if (article === null) {
    /* Removed in another tab: the row's absence says it, so no toast. */
    let row = isRowId(context.params.id)
      ? await articlesOf(context).articles.findById(context.params.id)
      : null
    return row?.issueId === issue.id && row.removedAt !== null ? back() : notFound()
  }
  let dialog = async (callout: FixCallout) =>
    renderDetail(context, issue, {
      fixing: await removeViewOf(context, issue, article, callout),
      status: IN_THE_WAY,
    })

  let outcome = await removeArticle(articleFixSetupOf(context), { id: article.id })
  switch (outcome.kind) {
    case 'removed':
      flashToast(context, ARTICLE_REMOVED_TOAST)
      flashIssueFixed(context, { focus: 'articles', issueId: issue.id })
      return back()
    case 'already-removed':
    case 'gone':
    case 'too-late':
      return back()
    case 'proofreading': {
      let toast = removeArticleTakenToast(outcome.step)
      flashToast(context, toast.message, 'neutral', undefined, toast.detail)
      return back()
    }
    case 'has-artworks':
      flashToast(context, REMOVE_ARTICLE_ARTWORKS_TOAST)
      return back()
    case 'closed':
      flashToast(context, removeArticleClosedToast(outcome.issueName))
      return back()
    case 'moved':
      return dialog(movedArticleFolderCallout(folderUrl(outcome.folderId), issue.name))
    case 'foreign':
      return dialog(articleForeignFilesCallout(foreignFilesOf(outcome.files)))
    case 'not-connected':
    case 'disconnected':
      return dialog(REMOVE_ARTICLE_DISCONNECTED)
    case 'unavailable':
      return dialog(REMOVE_ARTICLE_UNAVAILABLE)
  }
})
