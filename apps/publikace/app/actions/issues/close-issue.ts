import { redirect } from 'remix/response/redirect'

import { articleState, lacksConsent } from '../../domain/article.ts'
import { batchState } from '../../domain/artwork.ts'
import { closedToast, closeWarningText, type Issue } from '../../domain/issue.ts'
import { now } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { answeredFrom, askedFrom } from './asked-from.ts'
import { editorAction } from './editor-action.ts'
import { stepBackHref } from './issue-parts.tsx'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { renderStep } from './render-step.ts'
import { issuesOf, type PageContext } from './render.tsx'

/**
 * What the warning of _Uzavřít vydání_ counts (`12g`): the articles whose authors have not all
 * agreed, and the artworks of the batches still without consent, discarded ones aside.
 */
async function missingConsentOf(
  context: PageContext,
  issue: Issue,
): Promise<{ articles: number; artworks: number }> {
  let { articles, artworks } = articlesOf(context)
  let [created, batches] = await Promise.all([
    articles.listCreated(issue.id),
    artworks.artworks.listByIssue(issue.id),
  ])
  return {
    articles: created.filter((article) => lacksConsent(articleState(article))).length,
    artworks: batches
      .filter((batch) => batchState(batch) !== 'approved')
      .reduce((sum, batch) => sum + batch.artworks.length, 0),
  }
}

/*
 * `12g`: the dialog, with the warning while something still lacks consent. An issue closed
 * meanwhile goes back to the page, which shows it closed; an unfinished one cannot be.
 */
export const askCloseIssueAction = editorAction(routes.issues.askClose, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null || issue.completedAt === null) return notFound()
  let from = askedFrom(context)
  if (issue.closedAt !== null) {
    return redirect(stepBackHref(issue, from.returnTo, from.filter), 303)
  }
  let counts = await missingConsentOf(context, issue)
  return renderStep(context, {
    ...from,
    issue,
    kind: 'close',
    warning: closeWarningText(counts.articles, counts.artworks),
  })
})

/*
 * The state alone: the links and the jobs read it (`12g`). Nothing on Drive, the print
 * folder's sharing included (`03` row 8), and the Registr follows through the record queue.
 * A second answer to a dialog drawn twice changes nothing and says nothing.
 */
export const closeIssueAction = editorAction(routes.issues.close, async (context) => {
  let { store } = issuesOf(context)
  let issue = await store.findByName(context.params.name)
  if (issue === null || issue.completedAt === null) return notFound()
  let from = answeredFrom(context)
  if (await store.close(issue.id, now())) flashToast(context, closedToast(issue.name))
  return redirect(stepBackHref(issue, from.returnTo, from.filter), 303)
})
