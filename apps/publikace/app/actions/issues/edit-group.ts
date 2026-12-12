import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'

import type { GroupRow } from '../../data/artwork-groups.server.ts'
import { type ArtworkFilter, driveFileUrl } from '../../domain/artwork.ts'
import {
  canEditGroup,
  editGroupClosedToast,
  GROUP_CHANGED_MEANWHILE_TOAST,
  GROUP_NOTE_SAVED_TOAST,
  GROUP_REMOVED_MEANWHILE_TOAST,
  GROUP_RENAMED_TOAST,
  RENAME_GROUP_DISCONNECTED,
  RENAME_GROUP_FOLDER_MISSING,
  RENAME_GROUP_UNAVAILABLE,
  renameGroupMetaBinned,
} from '../../domain/group-fixes.ts'
import type { FixCallout } from '../../domain/issue-fixes.ts'
import type { Issue } from '../../domain/issue.ts'
import { editGroup } from '../../drive/group-fixes.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { detailHref, filterOf, withFilter } from './detail-href.ts'
import { flashGroupChanged } from './detail-marks.ts'
import { editorAction } from './editor-action.ts'
import { groupOf, isRemovedGroup } from './find-group.ts'
import type { GroupFixView } from './group-fix-dialogs.tsx'
import { groupFixSetupOf } from './group-fix-setup.ts'
import { notFound } from './not-found.ts'
import { formText } from './page-context.ts'
import { renderDetail } from './render-detail.tsx'
import { flashIssueFixed, IN_THE_WAY, issuesOf, REFUSED } from './render.tsx'

/** The dialog of `12f` over the detail, with the fields as typed and what it showed. */
function editGroupViewOf(
  issue: Issue,
  group: GroupRow,
  filter: ArtworkFilter,
  extra: {
    callout?: FixCallout
    errors?: { name: string | null; note: string | null }
    shown?: { name: string; note: string }
    values?: { name: string; note: string }
  },
): GroupFixView {
  let ids = { id: String(group.id), name: issue.name }
  let shown = extra.shown ?? { name: group.name, note: group.note }
  return {
    action: withFilter(routes.issues.editGroup.href(ids), filter),
    cancelHref: detailHref(issue, filter),
    currentName: group.name,
    errors: extra.errors ?? { name: null, note: null },
    kind: 'edit',
    shownName: shown.name,
    shownNote: shown.note,
    values: extra.values ?? { name: group.name, note: group.note },
    ...(extra.callout === undefined ? {} : { callout: extra.callout }),
  }
}

/* `12f`: the dialog with the name and the note in the fields, in an open issue. */
export const askEditGroupAction = editorAction(routes.issues.askEditGroup, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  let group = issue === null ? null : await groupOf(context, issue, context.params.id)
  if (issue === null || group === null) return notFound()
  let filter = filterOf(context)
  if (!canEditGroup(issue.closedAt === null)) return redirect(detailHref(issue, filter), 303)
  return renderDetail(context, issue, {
    groupFixing: editGroupViewOf(issue, group, filter, {}),
  })
})

/*
 * `12f`: a note alone in the row; a rename on Drive and in the row together, or neither. A
 * refusal the editor can mend stays in the dialog with the fields as typed; what changed
 * meanwhile reloads the detail with the reason, before any message of a field.
 */
export const editGroupAction = editorAction(routes.issues.editGroup, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null) return notFound()
  let filter = filterOf(context)
  let back = () => redirect(detailHref(issue, filter), 303)
  let group = await groupOf(context, issue, context.params.id)
  if (group === null) {
    if (!(await isRemovedGroup(context, issue, context.params.id))) return notFound()
    flashToast(context, GROUP_REMOVED_MEANWHILE_TOAST)
    return back()
  }
  let values = { name: formText(context, 'name'), note: formText(context, 'note') }
  let shown = { name: formText(context, 'shownName'), note: formText(context, 'shownNote') }
  let dialog = (extra: Parameters<typeof editGroupViewOf>[3], status: number) =>
    renderDetail(context, issue, {
      groupFixing: editGroupViewOf(issue, group, filter, { ...extra, shown, values }),
      status,
    })

  let outcome = await editGroup(groupFixSetupOf(context), {
    id: group.id,
    ...values,
    shownName: shown.name,
    shownNote: shown.note,
  })
  switch (outcome.kind) {
    case 'saved':
      flashToast(context, outcome.isRenamed ? GROUP_RENAMED_TOAST : GROUP_NOTE_SAVED_TOAST)
      flashGroupChanged(context.get(Session), group.id)
      flashIssueFixed(context, { focus: 'groups', issueId: issue.id })
      return back()
    case 'unchanged':
      return back()
    case 'invalid':
      return dialog({ errors: outcome.errors }, REFUSED)
    case 'changed-meanwhile':
      flashToast(context, GROUP_CHANGED_MEANWHILE_TOAST)
      return back()
    case 'closed':
      flashToast(context, editGroupClosedToast(outcome.issueName))
      return back()
    case 'gone':
      if (!(await isRemovedGroup(context, issue, context.params.id))) return notFound()
      flashToast(context, GROUP_REMOVED_MEANWHILE_TOAST)
      return back()
    case 'folder-missing':
      return dialog({ callout: RENAME_GROUP_FOLDER_MISSING }, IN_THE_WAY)
    case 'meta-binned':
      return dialog({ callout: renameGroupMetaBinned(driveFileUrl(outcome.fileId)) }, IN_THE_WAY)
    case 'not-connected':
    case 'disconnected':
      return dialog({ callout: RENAME_GROUP_DISCONNECTED }, IN_THE_WAY)
    case 'unavailable':
      return dialog({ callout: RENAME_GROUP_UNAVAILABLE }, IN_THE_WAY)
  }
})
