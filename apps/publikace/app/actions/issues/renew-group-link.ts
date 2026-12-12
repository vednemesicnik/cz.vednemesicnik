import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'

import type { GroupRow } from '../../data/artwork-groups.server.ts'
import type { Issue } from '../../domain/issue.ts'
import {
  GROUP_LINK_GROUP_REMOVED_TOAST,
  GROUP_LINK_RENEWED_TOAST,
  groupLinkChangedMeanwhileToast,
  renewGroupLinkTitle,
  renewLinkClosedToast,
} from '../../domain/link.ts'
import { now } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { detailHref, filterOf, withFilter } from './detail-href.ts'
import { flashGroupChanged } from './detail-marks.ts'
import { editorAction } from './editor-action.ts'
import { groupOf, isRemovedGroup } from './find-group.ts'
import type { GroupFixView } from './group-fix-dialogs.tsx'
import { notFound } from './not-found.ts'
import { articlesOf, formText } from './page-context.ts'
import { renderDetail } from './render-detail.tsx'
import { issuesOf, type PageContext } from './render.tsx'

/** `02g` over the detail, with the key of the link it shows, which the answer checks. */
function renewGroupLinkViewOf(
  context: PageContext,
  issue: Issue,
  group: GroupRow,
  shownKey: string,
): GroupFixView {
  let filter = filterOf(context)
  let ids = { id: String(group.id), name: issue.name }
  return {
    action: withFilter(routes.issues.renewGroupLink.href(ids), filter),
    cancelHref: detailHref(issue, filter),
    kind: 'renew',
    shownKey,
    title: renewGroupLinkTitle(group.name),
  }
}

/* `02g`: the dialog, in an open issue whose group has its link. */
export const askRenewGroupLinkAction = editorAction(
  routes.issues.askRenewGroupLink,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    let group = issue === null ? null : await groupOf(context, issue, context.params.id)
    if (issue === null || group === null) return notFound()
    let listed = (await articlesOf(context).artworks.groups.listByIssue(issue.id)).find(
      (each) => each.id === group.id,
    )
    if (issue.closedAt !== null || listed?.link == null) {
      return redirect(detailHref(issue, filterOf(context)), 303)
    }
    return renderDetail(context, issue, {
      groupFixing: renewGroupLinkViewOf(context, issue, group, listed.link.key),
    })
  },
)

/*
 * `02g`: the old key answers `02f` from this moment and the new one stands in the row, tinted,
 * with focus on its _Kopírovat_. A key other than the one the dialog showed writes nothing and
 * points at the link that is valid now in the same way.
 */
export const renewGroupLinkAction = editorAction(routes.issues.renewGroupLink, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null) return notFound()
  let back = () => redirect(detailHref(issue, filterOf(context)), 303)
  let group = await groupOf(context, issue, context.params.id)
  if (group === null) {
    if (!(await isRemovedGroup(context, issue, context.params.id))) return notFound()
    flashToast(context, GROUP_LINK_GROUP_REMOVED_TOAST)
    return back()
  }
  let outcome = await articlesOf(context).links.renewGroupLink({
    at: now(),
    groupId: group.id,
    shownKey: formText(context, 'shownKey'),
  })
  switch (outcome.kind) {
    case 'renewed':
      flashToast(context, GROUP_LINK_RENEWED_TOAST)
      flashGroupChanged(context.get(Session), group.id)
      return back()
    case 'changed-meanwhile':
      flashToast(context, groupLinkChangedMeanwhileToast(group.name))
      flashGroupChanged(context.get(Session), group.id)
      return back()
    case 'closed':
      flashToast(context, renewLinkClosedToast(outcome.issueName))
      return back()
    case 'gone':
      flashToast(context, GROUP_LINK_GROUP_REMOVED_TOAST)
      return back()
  }
})
