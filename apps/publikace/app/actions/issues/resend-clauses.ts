import { redirect } from 'remix/response/redirect'

import {
  RESEND_NOTHING_TOAST,
  resendClosedToast,
  resentClausesToast,
} from '../../domain/approvals.ts'
import { parseStamp } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { detailHref, filterOf } from './detail-href.ts'
import { editorAction } from './editor-action.ts'
import { articleOf } from './find-article.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { issuesOf } from './render.tsx'

export const resendClausesAction = editorAction(routes.issues.resendClauses, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  let article = issue === null ? null : await articleOf(context, issue, context.params.id)
  let markedAt = parseStamp(context.url.searchParams.get('marked'))
  if (issue === null || article === null || markedAt === null) return notFound()
  let outcome = await articlesOf(context).articles.resendClauses(article.id, markedAt)
  if (outcome.kind === 'gone') return notFound()
  if (outcome.kind === 'done') flashToast(context, resentClausesToast(outcome.count))
  else if (outcome.kind === 'closed') flashToast(context, resendClosedToast(outcome.issueName))
  else flashToast(context, RESEND_NOTHING_TOAST)
  return redirect(detailHref(issue, filterOf(context), article.id), 303)
})
