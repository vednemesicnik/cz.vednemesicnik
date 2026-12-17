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

/* `12j`: every folder of the group asked again, then back to the detail with what came of
   it, as under an article. */
export const checkGroupFoldersAction = editorAction(
  routes.issues.checkGroupFolders,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    if (issue === null) return notFound()
    let { articles, artworks } = articlesOf(context)
    let groupId = context.params.id
    let group = isRowId(groupId)
      ? ((await artworks.groups.listByIssue(issue.id)).find((each) => each.id === groupId) ?? null)
      : null
    if (group === null) return notFound()
    let back = () => redirect(detailHref(issue, filterOf(context)), 303)

    let token = await artworks.token()
    if (!token.ok) {
      flashTokenFailure(context, token, context.get(DriveAccount).expectedEmail)
      return back()
    }
    let checked = recordedMissing(group)
    let check = await checkArticleFolders(
      { articles, folders: artworks.folders(token.accessToken), groups: artworks.groups, now },
      { ...group, kind: 'group' },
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
