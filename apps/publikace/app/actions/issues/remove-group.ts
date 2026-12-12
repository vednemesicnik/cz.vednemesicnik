import { redirect } from 'remix/response/redirect'

import type { GroupRow } from '../../data/artwork-groups.server.ts'
import {
  canRemoveGroup,
  GROUP_REMOVED_TOAST,
  groupForeignFilesCallout,
  movedGroupFolderCallout,
  REMOVE_GROUP_ARTWORKS_TOAST,
  REMOVE_GROUP_DISCONNECTED,
  REMOVE_GROUP_UNAVAILABLE,
  removeGroupClosedToast,
  removeGroupDialogText,
  removeGroupTitle,
} from '../../domain/group-fixes.ts'
import type { FixCallout } from '../../domain/issue-fixes.ts'
import { folderUrl, type Issue } from '../../domain/issue.ts'
import { removeGroup } from '../../drive/group-fixes.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { detailHref, filterOf, withFilter } from './detail-href.ts'
import { editorAction } from './editor-action.ts'
import { groupOf, isRemovedGroup } from './find-group.ts'
import { foreignFilesOf } from './foreign-files.ts'
import type { GroupFixView } from './group-fix-dialogs.tsx'
import { groupFixSetupOf } from './group-fix-setup.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { renderDetail } from './render-detail.tsx'
import { flashIssueFixed, IN_THE_WAY, issuesOf, type PageContext } from './render.tsx'

/** The removal dialog of `12f` over the detail, with what it says about the discarded batches. */
async function removeGroupViewOf(
  context: PageContext,
  issue: Issue,
  group: GroupRow,
  callout?: FixCallout,
): Promise<GroupFixView> {
  let filter = filterOf(context)
  let ids = { id: String(group.id), name: issue.name }
  let discarded = await articlesOf(context).artworks.artworks.discardedOf({
    articleId: null,
    groupId: group.id,
  })
  return {
    action: withFilter(routes.issues.removeGroup.href(ids), filter),
    cancelHref: detailHref(issue, filter),
    kind: 'remove',
    paragraphs: removeGroupDialogText(discarded),
    title: removeGroupTitle(group.name),
    ...(callout === undefined ? {} : { callout }),
  }
}

/* `12f`: the dialog, while the group can be removed. */
export const askRemoveGroupAction = editorAction(routes.issues.askRemoveGroup, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  let group = issue === null ? null : await groupOf(context, issue, context.params.id)
  if (issue === null || group === null) return notFound()
  let listed = (await articlesOf(context).artworks.groups.listByIssue(issue.id)).find(
    (each) => each.id === group.id,
  )
  if (!canRemoveGroup(listed?.artworks ?? 0, issue.closedAt === null)) {
    return redirect(detailHref(issue, filterOf(context)), 303)
  }
  return renderDetail(context, issue, {
    groupFixing: await removeGroupViewOf(context, issue, group),
  })
})

/*
 * `12f`: the row and the folder together, or neither. A refusal on Drive the editor can
 * mend stays in the dialog; what changed meanwhile reloads the detail with the reason.
 */
export const removeGroupAction = editorAction(routes.issues.removeGroup, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null) return notFound()
  let back = () => redirect(detailHref(issue, filterOf(context)), 303)
  let group = await groupOf(context, issue, context.params.id)
  if (group === null) {
    /* Removed in another tab: the row's absence says it, so no toast, as for an article. */
    return (await isRemovedGroup(context, issue, context.params.id)) ? back() : notFound()
  }
  let dialog = async (callout: FixCallout) =>
    renderDetail(context, issue, {
      groupFixing: await removeGroupViewOf(context, issue, group, callout),
      status: IN_THE_WAY,
    })

  let outcome = await removeGroup(groupFixSetupOf(context), { id: group.id })
  switch (outcome.kind) {
    case 'removed':
      flashToast(context, GROUP_REMOVED_TOAST)
      flashIssueFixed(context, { focus: 'groups', issueId: issue.id })
      return back()
    case 'already-removed':
    case 'gone':
      return back()
    case 'has-artworks':
      flashToast(context, REMOVE_GROUP_ARTWORKS_TOAST)
      return back()
    case 'closed':
      flashToast(context, removeGroupClosedToast(outcome.issueName))
      return back()
    case 'moved':
      return dialog(movedGroupFolderCallout(folderUrl(outcome.folderId), issue.name))
    case 'foreign':
      return dialog(groupForeignFilesCallout(foreignFilesOf(outcome.files)))
    case 'not-connected':
    case 'disconnected':
      return dialog(REMOVE_GROUP_DISCONNECTED)
    case 'unavailable':
      return dialog(REMOVE_GROUP_UNAVAILABLE)
  }
})
