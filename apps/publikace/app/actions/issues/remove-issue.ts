import { redirect } from 'remix/response/redirect'

import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import {
  canRemove,
  type FixCallout,
  foreignFilesCallout,
  type IssueContents,
  movedFolderCallout,
  REMOVE_DISCONNECTED,
  REMOVE_RACE_ARTICLE_TOAST,
  REMOVE_RACE_GROUP_TOAST,
  REMOVE_UNAVAILABLE,
  REMOVED_ALREADY_TOAST,
  removedToast,
} from '../../domain/issue-fixes.ts'
import { folderUrl, type Issue } from '../../domain/issue.ts'
import { removeIssue } from '../../drive/issue-setup.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { answeredFrom, askedFrom } from './asked-from.ts'
import { editorAction } from './editor-action.ts'
import { foreignFilesOf } from './foreign-files.ts'
import { stepBackHref } from './issue-parts.tsx'
import { notFound } from './not-found.ts'
import { articlesOf, formText } from './page-context.ts'
import { renderStep } from './render-step.ts'
import { flashIssueFixed, IN_THE_WAY, issuesOf, type PageContext } from './render.tsx'

/** What the issue holds, as its row counts it: created articles and created groups (`12u`). */
async function contentsOf(context: PageContext, issue: Issue): Promise<IssueContents> {
  let { articles, artworks } = articlesOf(context)
  let [created, groups] = await Promise.all([
    articles.listCreated(issue.id),
    artworks.groups.listByIssue(issue.id),
  ])
  return { articles: created.length, groups: groups.length }
}

/* `12w`: the dialog, for an issue with no article and no group. */
export const askRemoveIssueAction = editorAction(routes.issues.askRemove, async (context) => {
  let { hasRegistry, store } = issuesOf(context)
  let issue = await store.findByName(context.params.name)
  if (issue === null) return notFound()
  let from = askedFrom(context)
  if (!canRemove(await contentsOf(context, issue))) {
    return redirect(stepBackHref(issue, from.returnTo, from.filter), 303)
  }
  return renderStep(context, { ...from, hasRegistry, issue, kind: 'remove', warning: null })
})

/*
 * `12w`: always back to the overview, since the detail is gone with the issue. An article or
 * a group that came meanwhile leaves the issue as it was and opens its detail.
 */
export const removeIssueAction = editorAction(routes.issues.remove, async (context) => {
  let { hasRegistry, setup, store } = issuesOf(context)
  let id = formText(context, 'id')
  let issue = isRowId(id) ? await store.findById(id) : null
  if (issue === null) return notFound()
  let from = answeredFrom(context)
  let overview = stepBackHref(issue, 'overview', from.filter)
  let dialog = (callout: FixCallout) =>
    renderStep(
      context,
      { ...from, callout, hasRegistry, issue, kind: 'remove', warning: null },
      IN_THE_WAY,
    )

  let outcome = await removeIssue(setup, { id })
  switch (outcome.kind) {
    case 'removed':
      flashToast(context, removedToast(outcome.issue.name))
      flashIssueFixed(context, { focus: 'heading' })
      return redirect(overview, 303)
    case 'already-removed':
      flashToast(context, REMOVED_ALREADY_TOAST)
      return redirect(overview, 303)
    case 'has-article':
    case 'has-group':
      flashToast(
        context,
        outcome.kind === 'has-article' ? REMOVE_RACE_ARTICLE_TOAST : REMOVE_RACE_GROUP_TOAST,
      )
      return redirect(routes.issues.show.href({ name: outcome.issue.name }), 303)
    case 'moved':
      return dialog(movedFolderCallout(folderUrl(outcome.folderId)))
    case 'foreign':
      return dialog(foreignFilesCallout(foreignFilesOf(outcome.files)))
    case 'not-connected':
    case 'disconnected':
      return dialog(REMOVE_DISCONNECTED)
    case 'unavailable':
      return dialog(REMOVE_UNAVAILABLE)
  }
})
