import { redirect } from 'remix/response/redirect'

import type { Article } from '../../data/articles.server.ts'
import {
  ARTICLE_RENAMED_MEANWHILE_TOAST,
  ARTICLE_RENAMED_TOAST,
  articleRenameClosedToast,
  canRenameArticle,
  RENAME_ARTICLE_DISCONNECTED,
  RENAME_ARTICLE_DOC_MISSING,
  RENAME_ARTICLE_FOLDER_MISSING,
  RENAME_ARTICLE_UNAVAILABLE,
  renameArticleMetaBinned,
  renameTooLateToast,
} from '../../domain/article-fixes.ts'
import { type ArtworkFilter, driveFileUrl } from '../../domain/artwork.ts'
import type { FixCallout } from '../../domain/issue-fixes.ts'
import type { Issue } from '../../domain/issue.ts'
import { checkArticleName } from '../../domain/public/article-form.ts'
import { now } from '../../domain/time.ts'
import { renameArticle } from '../../drive/article-fixes.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import type { ArticleFixView } from './article-fix-dialogs.tsx'
import { articleFixSetupOf } from './article-fix-setup.ts'
import { detailHref, filterOf, withFilter } from './detail-href.ts'
import { editorAction } from './editor-action.ts'
import { articleOf } from './find-article.ts'
import { notFound } from './not-found.ts'
import { formText } from './page-context.ts'
import { renderDetail } from './render-detail.tsx'
import { flashIssueFixed, IN_THE_WAY, issuesOf, REFUSED } from './render.tsx'

/** The dialog of `12x` over the detail, with the name in the field and the one it showed. */
function renameViewOf(
  issue: Issue,
  article: Article,
  filter: ArtworkFilter,
  extra: { callout?: FixCallout; fieldError?: string; name: string; shownName?: string },
): ArticleFixView {
  let ids = { id: String(article.id), name: issue.name }
  return {
    action: withFilter(routes.issues.renameArticle.href(ids), filter),
    cancelHref: detailHref(issue, filter),
    kind: 'rename',
    shownName: extra.shownName ?? article.name,
    ...(extra.callout === undefined ? {} : { callout: extra.callout }),
    ...(extra.fieldError === undefined ? {} : { fieldError: extra.fieldError }),
    name: extra.name,
  }
}

/* `12x`: the dialog with the name in the field, while the article can be renamed. */
export const askRenameArticleAction = editorAction(
  routes.issues.askRenameArticle,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    let article = issue === null ? null : await articleOf(context, issue, context.params.id)
    if (issue === null || article === null) return notFound()
    let filter = filterOf(context)
    if (!canRenameArticle(article, issue.closedAt === null)) {
      return redirect(detailHref(issue, filter), 303)
    }
    return renderDetail(context, issue, {
      fixing: renameViewOf(issue, article, filter, { name: article.name }),
    })
  },
)

/*
 * `12x`: Drive and the row together, or neither. A refusal the editor can mend stays in the
 * dialog with the name as typed; what changed meanwhile reloads the detail with the reason.
 */
export const renameArticleAction = editorAction(routes.issues.renameArticle, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  let article = issue === null ? null : await articleOf(context, issue, context.params.id)
  if (issue === null || article === null) return notFound()
  let filter = filterOf(context)
  let back = () => redirect(detailHref(issue, filter), 303)
  let typed = formText(context, 'name')
  let shownName = formText(context, 'shownName')
  let dialog = (extra: { callout?: FixCallout; fieldError?: string }, status: number) =>
    renderDetail(context, issue, {
      fixing: renameViewOf(issue, article, filter, { ...extra, name: typed, shownName }),
      status,
    })
  let checked = checkArticleName(typed)
  if (!checked.ok) return dialog({ fieldError: checked.error.message }, REFUSED)

  let outcome = await renameArticle(articleFixSetupOf(context), {
    id: article.id,
    name: checked.name,
    shownName,
  })
  switch (outcome.kind) {
    case 'renamed':
      flashToast(context, ARTICLE_RENAMED_TOAST)
      flashIssueFixed(context, { focus: 'articles', issueId: issue.id })
      return back()
    case 'unchanged':
      return back()
    case 'renamed-meanwhile':
      flashToast(context, ARTICLE_RENAMED_MEANWHILE_TOAST)
      return back()
    case 'final-version': {
      let toast = renameTooLateToast(outcome.step, now())
      flashToast(context, toast.message, 'neutral', undefined, toast.detail)
      return back()
    }
    case 'closed':
      flashToast(context, articleRenameClosedToast(outcome.issueName))
      return back()
    case 'gone':
      return notFound()
    case 'folder-missing':
      return dialog({ callout: RENAME_ARTICLE_FOLDER_MISSING }, IN_THE_WAY)
    case 'doc-missing':
      return dialog({ callout: RENAME_ARTICLE_DOC_MISSING }, IN_THE_WAY)
    case 'meta-binned':
      return dialog({ callout: renameArticleMetaBinned(driveFileUrl(outcome.fileId)) }, IN_THE_WAY)
    case 'not-connected':
    case 'disconnected':
      return dialog({ callout: RENAME_ARTICLE_DISCONNECTED }, IN_THE_WAY)
    case 'unavailable':
      return dialog({ callout: RENAME_ARTICLE_UNAVAILABLE }, IN_THE_WAY)
  }
})
