import {
  answerPortalWaiting,
  type PortalAnswer,
} from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import type { EnvelopeCaller } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { createAction } from 'remix/router'

import type { EditorStandingCheck } from '../../../auth/editor-standing.server.ts'
import type { ArticleStore } from '../../../data/articles.server.ts'
import type { IssueStore } from '../../../data/issues.server.ts'
import { issueState } from '../../../domain/issue.ts'
import { absoluteUrl } from '../../../domain/link.ts'
import { routes } from '../../../routes.ts'

export type PortalWaitingDependencies = {
  articles: Pick<ArticleStore, 'countsByIssue'>
  /** Portál, or nobody while `SOURCE_SECRET_PORTAL` is unset. */
  callers: readonly EnvelopeCaller[]
  isEditor: EditorStandingCheck
  issues: Pick<IssueStore, 'list'>
  now: () => Temporal.Instant
  /** `APP_ORIGIN`, which the card's link leads to and Portál checks it against. */
  origin: string
}

/**
 * `POST /api/v1/portal/waiting`, Portál's question of what waits for an address
 * (`apps/portal/docs/architecture.md` § Sources). An editor-in-chief, by Publikace's own rule, is
 * told how the issue in progress stands: one `issue-progress` card with how many of its articles
 * are _Schváleno_ of how many there are, and a link to its detail. Anybody else, and anybody the
 * membership service cannot vouch for right now, is told nothing waits.
 *
 * The call, its refusals and the log are the server kit's (`answerPortalWaiting`); the answer
 * carries counts and a link, never a title or a name.
 */
export function createAnswerWaitingAction(dependencies: PortalWaitingDependencies) {
  let { articles, callers, isEditor, issues, now, origin } = dependencies

  async function answer(email: string): Promise<PortalAnswer> {
    let standing = await isEditor(email)
    if (standing !== 'editor') return { cards: [], outcome: `nothing, ${standing}` }
    /* The list keeps each state newest first, so this is the newest active issue. */
    let issue = (await issues.list()).find((item) => issueState(item) === 'active')
    if (issue === undefined) return { cards: [], outcome: 'nothing, no issue in progress' }
    let count = (await articles.countsByIssue()).get(issue.id) ?? { approved: 0, total: 0 }
    return {
      cards: [
        {
          count: count.approved,
          href: absoluteUrl(origin, routes.issues.show.href({ name: issue.name })),
          kind: 'issue-progress',
          total: count.total,
        },
      ],
      outcome: 'the issue in progress',
    }
  }

  return createAction(routes.api.portal.waiting, (context) =>
    answerPortalWaiting(context.request, { answer, callers, now }),
  )
}
