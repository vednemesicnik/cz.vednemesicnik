import { redirect } from 'remix/response/redirect'

import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { driveFileUrl } from '../../domain/artwork.ts'
import {
  binnedFilesCallout,
  canRename,
  type FixCallout,
  missingFoldersCallout,
  REMOVED_ALREADY_TOAST,
  RENAME_DISCONNECTED,
  RENAME_ISSUE_FOLDER_MISSING,
  RENAME_UNAVAILABLE,
  renameArticlesFolderMissing,
  renameClosedToast,
  RENAMED_MEANWHILE_TOAST,
  RENAMED_TOAST,
} from '../../domain/issue-fixes.ts'
import { checkIssueName, duplicateNameMessage, folderUrl, type Issue } from '../../domain/issue.ts'
import { renameIssue } from '../../drive/issue-setup.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { answeredFrom, askedFrom } from './asked-from.ts'
import { editorAction } from './editor-action.ts'
import { stepBackHref } from './issue-parts.tsx'
import { notFound } from './not-found.ts'
import { formText } from './page-context.ts'
import { renderStep } from './render-step.ts'
import { flashIssueFixed, IN_THE_WAY, issuesOf, REFUSED } from './render.tsx'

/* `12v`: the dialog with the name in the field, for an issue that is not closed. */
export const askRenameIssueAction = editorAction(routes.issues.askRename, async (context) => {
  let { hasRegistry, store } = issuesOf(context)
  let issue = await store.findByName(context.params.name)
  if (issue === null) return notFound()
  let from = askedFrom(context)
  if (!canRename(issue)) return redirect(stepBackHref(issue, from.returnTo, from.filter), 303)
  return renderStep(context, {
    ...from,
    hasRegistry,
    issue,
    kind: 'rename',
    name: issue.name,
    warning: null,
  })
})

/*
 * `12v`: by the ID the form carries, so somebody else's rename meanwhile is answered with
 * what holds now rather than with a 404. A refusal the editor can mend comes back in the
 * dialog with the name as typed; a race closes it with a toast.
 */
export const renameIssueAction = editorAction(routes.issues.rename, async (context) => {
  let { hasRegistry, setup, store } = issuesOf(context)
  let id = formText(context, 'id')
  let issue = isRowId(id) ? await store.findById(id) : null
  if (issue === null) return notFound()
  let from = answeredFrom(context)
  let back = (current: Issue) => stepBackHref(current, from.returnTo, from.filter)
  if (issue.removedAt !== null) {
    flashToast(context, REMOVED_ALREADY_TOAST)
    return redirect(stepBackHref(issue, 'overview', from.filter), 303)
  }
  let shownName = formText(context, 'shownName')
  if (issue.name !== shownName) {
    flashToast(context, RENAMED_MEANWHILE_TOAST)
    return redirect(routes.issues.show.href({ name: issue.name }), 303)
  }

  let typed = formText(context, 'name')
  let dialog = (extra: { callout?: FixCallout; fieldError?: string }, status: number) =>
    renderStep(
      context,
      { ...from, ...extra, hasRegistry, issue, kind: 'rename', name: typed, warning: null },
      status,
    )
  let checked = checkIssueName(typed)
  if (!checked.ok) return dialog({ fieldError: checked.message }, REFUSED)

  let outcome = await renameIssue(setup, { id, name: checked.name, shownName })
  switch (outcome.kind) {
    case 'renamed':
      flashToast(context, RENAMED_TOAST)
      if (from.returnTo === 'overview') {
        flashIssueFixed(context, { focus: 'row', issueId: outcome.issue.id })
      } else {
        flashIssueFixed(context, { focus: 'title', issueId: outcome.issue.id })
      }
      return redirect(back(outcome.issue), 303)
    case 'unchanged':
      return redirect(back(issue), 303)
    case 'duplicate':
      return dialog({ fieldError: duplicateNameMessage(outcome.existingName) }, REFUSED)
    case 'closed':
      flashToast(context, renameClosedToast(outcome.issue.name))
      return redirect(back(outcome.issue), 303)
    case 'renamed-meanwhile':
      flashToast(context, RENAMED_MEANWHILE_TOAST)
      return redirect(routes.issues.show.href({ name: outcome.issue.name }), 303)
    case 'removed':
      flashToast(context, REMOVED_ALREADY_TOAST)
      return redirect(stepBackHref(issue, 'overview', from.filter), 303)
    case 'issue-folder-missing':
      return dialog({ callout: RENAME_ISSUE_FOLDER_MISSING }, IN_THE_WAY)
    case 'articles-folder-missing':
      return dialog({ callout: renameArticlesFolderMissing(outcome.name) }, IN_THE_WAY)
    case 'folders-missing': {
      let named = (each: { fileId: string; name: string }) => ({
        href: folderUrl(each.fileId),
        name: each.name,
      })
      let callout = missingFoldersCallout(outcome.articles.map(named), outcome.groups.map(named))
      return dialog({ callout }, IN_THE_WAY)
    }
    case 'files-binned': {
      let callout = binnedFilesCallout(
        outcome.files.map((file) => ({
          href: driveFileUrl(file.fileId),
          kind: file.holder,
          name: file.name,
        })),
      )
      return dialog({ callout }, IN_THE_WAY)
    }
    case 'not-connected':
    case 'disconnected':
      return dialog({ callout: RENAME_DISCONNECTED }, IN_THE_WAY)
    case 'unavailable':
      return dialog({ callout: RENAME_UNAVAILABLE }, IN_THE_WAY)
  }
})
