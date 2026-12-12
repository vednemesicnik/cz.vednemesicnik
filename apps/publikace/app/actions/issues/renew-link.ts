import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'

import {
  LINK_CHANGED_MEANWHILE_TOAST,
  RENEWED_TOAST,
  renewLinkClosedToast,
} from '../../domain/link.ts'
import { now } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { flashLinkChanged } from './detail-marks.ts'
import { editorAction } from './editor-action.ts'
import { notFound } from './not-found.ts'
import { articlesOf, formText } from './page-context.ts'
import { renderDetail } from './render-detail.tsx'
import { issuesOf } from './render.tsx'

export const askRenewLinkAction = editorAction(routes.issues.askRenewLink, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null || issue.completedAt === null || issue.closedAt !== null) return notFound()
  let link = await articlesOf(context).links.articleLinkOf(issue.id)
  if (link === null) return notFound()
  return renderDetail(context, issue, { renewing: { shownKey: link.key } })
})

/* `02d`: the old key answers `02e` from this moment, and the new one starts from nothing. */
export const renewLinkAction = editorAction(routes.issues.renewLink, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null || issue.completedAt === null) return notFound()
  /* Closed while the dialog was open: the detail says so, as for a group's link (`02g`). */
  if (issue.closedAt !== null) {
    flashToast(context, renewLinkClosedToast(issue.name))
    return redirect(routes.issues.show.href({ name: issue.name }), 303)
  }
  let outcome = await articlesOf(context).links.renew(
    issue.id,
    formText(context, 'shownKey'),
    now(),
  )
  flashToast(context, outcome.kind === 'renewed' ? RENEWED_TOAST : LINK_CHANGED_MEANWHILE_TOAST)
  flashLinkChanged(context.get(Session), issue.name)
  return redirect(routes.issues.show.href({ name: issue.name }), 303)
})
