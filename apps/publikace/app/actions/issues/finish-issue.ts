import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'

import { disconnectedBanner } from '../../domain/drive-account.ts'
import {
  FINISH_UNAVAILABLE_TOAST,
  finishedToast,
  issueFilterSearch,
  notConnectedToast,
  parseIssueFilter,
} from '../../domain/issue.ts'
import { finishIssue } from '../../drive/issue-setup.server.ts'
import { DriveAccount } from '../../middleware/drive-account.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { flashFolderGone, flashLinkChanged } from './detail-marks.ts'
import { editorAction } from './editor-action.ts'
import { notFound } from './not-found.ts'
import { formText } from './page-context.ts'
import { issuesOf } from './render.tsx'

/*
 * _Dokončit vydání_ acts without a question (`12i`), so every answer but one is a toast on
 * the page it was clicked on: the row of the overview, or the detail. A gone issue folder
 * is the exception, a Callout in the detail that says how to bring it back, because it
 * holds until somebody does; it goes there by a redirect too, so the address stays one a
 * reload can open.
 */
export const finishIssueAction = editorAction(routes.issues.finish, async (context) => {
  let { setup, store } = issuesOf(context)
  let issue = await store.findByName(context.params.name)
  if (issue === null) return notFound()

  let isFromOverview = formText(context, 'returnTo') === 'overview'
  let filter = parseIssueFilter(formText(context, 'state'))
  let back = () =>
    redirect(
      isFromOverview
        ? `${routes.home.href()}${issueFilterSearch(filter)}`
        : routes.issues.show.href({ name: issue.name }),
      303,
    )
  let { expectedEmail } = context.get(DriveAccount)

  let outcome = await finishIssue(setup, issue)
  switch (outcome.kind) {
    case 'finished':
      flashToast(context, finishedToast(issue.name))
      flashLinkChanged(context.get(Session), issue.name)
      return back()
    case 'folder-gone':
      flashFolderGone(context.get(Session), issue.name)
      return redirect(routes.issues.show.href({ name: issue.name }), 303)
    case 'not-found':
      return notFound()
    case 'unavailable':
      flashToast(context, FINISH_UNAVAILABLE_TOAST, 'error')
      return back()
    case 'not-connected':
      flashToast(context, notConnectedToast(expectedEmail), 'error')
      return back()
    case 'disconnected':
      flashToast(context, disconnectedBanner(expectedEmail), 'error')
      return back()
  }
})
