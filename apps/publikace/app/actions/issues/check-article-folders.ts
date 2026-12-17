import { redirect } from 'remix/response/redirect'

import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { CHECK_UNAVAILABLE_TOAST, checkedToast } from '../../domain/article-folders.ts'
import { now } from '../../domain/time.ts'
import { checkArticleFolders, recordedMissing } from '../../drive/article-folders.server.ts'
import { DriveAccount } from '../../middleware/drive-account.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { detailHref, filterOf } from './detail-href.ts'
import { editorAction } from './editor-action.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { issuesOf } from './render.tsx'
import { flashTokenFailure } from './token-failure-toast.ts'

/* `12j`: every folder of the article asked again, then back to the detail with what came
   of it. */
export const checkArticleFoldersAction = editorAction(
  routes.issues.checkArticleFolders,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    if (issue === null) return notFound()
    let { articles, artworks } = articlesOf(context)
    let articleId = context.params.id
    let article = isRowId(articleId)
      ? ((await articles.listCreated(issue.id)).find((each) => each.id === articleId) ?? null)
      : null
    if (article === null) return notFound()
    let back = () => redirect(detailHref(issue, filterOf(context)), 303)

    let token = await artworks.token()
    if (!token.ok) {
      flashTokenFailure(context, token, context.get(DriveAccount).expectedEmail)
      return back()
    }
    let checked = recordedMissing(article)
    let check = await checkArticleFolders(
      { articles, folders: artworks.folders(token.accessToken), now },
      { ...article, kind: 'article' },
    )
    if (check === 'unavailable') {
      flashToast(context, CHECK_UNAVAILABLE_TOAST, 'error')
      return back()
    }
    let toast = checkedToast(checked, check.missing)
    flashToast(context, toast.text, toast.tone === 'error' ? 'error' : undefined)
    return back()
  },
)
