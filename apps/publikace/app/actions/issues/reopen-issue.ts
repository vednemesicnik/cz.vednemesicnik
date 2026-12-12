import { redirect } from 'remix/response/redirect'

import { reopenedToast } from '../../domain/issue.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { answeredFrom, askedFrom } from './asked-from.ts'
import { editorAction } from './editor-action.ts'
import { stepBackHref } from './issue-parts.tsx'
import { notFound } from './not-found.ts'
import { renderStep } from './render-step.ts'
import { issuesOf } from './render.tsx'

export const askReopenIssueAction = editorAction(routes.issues.askReopen, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null || issue.completedAt === null) return notFound()
  let from = askedFrom(context)
  if (issue.closedAt === null) {
    return redirect(stepBackHref(issue, from.returnTo, from.filter), 303)
  }
  return renderStep(context, { ...from, issue, kind: 'reopen', warning: null })
})

/* `12h`: the same keys work again, so the links in the newsroom's conversations do too. */
export const reopenIssueAction = editorAction(routes.issues.reopen, async (context) => {
  let { store } = issuesOf(context)
  let issue = await store.findByName(context.params.name)
  if (issue === null || issue.completedAt === null) return notFound()
  let from = answeredFrom(context)
  if (await store.reopen(issue.id)) flashToast(context, reopenedToast(issue.name))
  return redirect(stepBackHref(issue, from.returnTo, from.filter), 303)
})
