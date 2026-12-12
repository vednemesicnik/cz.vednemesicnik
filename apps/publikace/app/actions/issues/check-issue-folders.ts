import { redirect } from 'remix/response/redirect'

import { CHECK_UNAVAILABLE_TOAST, checkedToast } from '../../domain/article-folders.ts'
import { shownIssueMark } from '../../domain/issue-folders.ts'
import { now } from '../../domain/time.ts'
import { checkIssueFolders } from '../../drive/issue-folders.server.ts'
import { DriveAccount } from '../../middleware/drive-account.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { detailHref, filterOf } from './detail-href.ts'
import { editorAction } from './editor-action.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { issuesOf } from './render.tsx'
import { flashTokenFailure } from './token-failure-toast.ts'

/* `12j`: the issue's folders asked again, then back to the detail with what came of it.
   The detail's own check then takes the marks of the articles' folders that came back with
   the issue folder. */
export const checkIssueFoldersAction = editorAction(
  routes.issues.checkIssueFolders,
  async (context) => {
    let { store } = issuesOf(context)
    let issue = await store.findByName(context.params.name)
    if (issue === null) return notFound()
    let back = () => redirect(detailHref(issue, filterOf(context)), 303)

    let token = await articlesOf(context).artworks.token()
    if (!token.ok) {
      flashTokenFailure(context, token, context.get(DriveAccount).expectedEmail)
      return back()
    }
    /* The toast speaks of the folder the Callout named, never of one it kept quiet about. */
    let shown = shownIssueMark(issue)
    let checked = shown === null ? [] : [shown.kind]
    let check = await checkIssueFolders(
      { folders: articlesOf(context).artworks.folders(token.accessToken), issues: store, now },
      issue,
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
