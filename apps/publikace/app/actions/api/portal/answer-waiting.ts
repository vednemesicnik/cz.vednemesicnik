import {
  answerPortalWaiting,
  type PortalAnswer,
  type PortalCard,
} from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import type { EnvelopeCaller } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { createAction } from 'remix/router'

import type { EditorStandingCheck } from '../../../auth/editor-standing.server.ts'
import type { ProofreaderStandingCheck } from '../../../auth/proofreader-standing.server.ts'
import type { ArticleStore } from '../../../data/articles.server.ts'
import type { ArtworkStore } from '../../../data/artworks.server.ts'
import type { IssueStore } from '../../../data/issues.server.ts'
import { issueState } from '../../../domain/issue.ts'
import { absoluteUrl } from '../../../domain/link.ts'
import { combine, type WaitingSummary } from '../../../domain/waiting-summary.ts'
import { routes } from '../../../routes.ts'

export type PortalWaitingDependencies = {
  articles: Pick<ArticleStore, 'countsByIssue' | 'queueSummary' | 'reviewSummary'>
  artworks: Pick<ArtworkStore, 'reviewSummary'>
  /** Portál, or nobody while `SOURCE_SECRET_PORTAL` is unset. */
  callers: readonly EnvelopeCaller[]
  isEditor: EditorStandingCheck
  isProofreader: ProofreaderStandingCheck
  issues: Pick<IssueStore, 'list'>
  now: () => Temporal.Instant
  /** `APP_ORIGIN`, which the cards' links lead to and Portál checks them against. */
  origin: string
}

/**
 * `POST /api/v1/portal/waiting`, Portál's question of what waits for an address
 * (`apps/portal/docs/architecture.md` § Sources), answered by Publikace's own rules:
 *
 * - an editor-in-chief is told how the issue in progress stands, one `issue-progress` card with
 *   how many of its articles are _Schváleno_ of how many there are, and a link to its detail; and
 *   what _Ke kontrole_ holds, one `review` card with the panel's number of articles and artworks
 *   together, since when the oldest waits, and a link to it;
 * - a proofreader is told how many articles wait to be taken, one `proofreading` card with the
 *   panel's number, since when the earliest was handed over, and a link to _Korektura_.
 *
 * A waiting card is sent with a count of 0 when nothing waits. A role the membership service
 * cannot vouch for right now gives none of its cards, and anybody with neither role is told
 * nothing waits.
 *
 * The call, its refusals and the log are the server kit's (`answerPortalWaiting`); the answer
 * carries counts, times and links, never a title, a name or a reply.
 */
export function createAnswerWaitingAction(dependencies: PortalWaitingDependencies) {
  let { articles, artworks, callers, isEditor, isProofreader, issues, now, origin } = dependencies

  function waitingCard(kind: string, href: string, summary: WaitingSummary): PortalCard {
    let { count, oldestAt } = summary
    return {
      count,
      href: absoluteUrl(origin, href),
      kind,
      ...(oldestAt === null ? {} : { oldestAt: oldestAt.toString() }),
    }
  }

  async function editorCards(): Promise<PortalCard[]> {
    let cards: PortalCard[] = []
    /* The list keeps each state newest first, so this is the newest active issue. */
    let issue = (await issues.list()).find((item) => issueState(item) === 'active')
    if (issue !== undefined) {
      let count = (await articles.countsByIssue()).get(issue.id) ?? { approved: 0, total: 0 }
      cards.push({
        count: count.approved,
        href: absoluteUrl(origin, routes.issues.show.href({ name: issue.name })),
        kind: 'issue-progress',
        total: count.total,
      })
    }
    let [clauses, batches] = await Promise.all([articles.reviewSummary(), artworks.reviewSummary()])
    cards.push(waitingCard('review', routes.review.index.href(), combine(clauses, batches)))
    return cards
  }

  async function answer(email: string): Promise<PortalAnswer> {
    let [editor, proofreader] = await Promise.all([isEditor(email), isProofreader(email)])
    let cards: PortalCard[] = []
    if (editor === 'editor') cards.push(...(await editorCards()))
    if (proofreader === 'proofreader') {
      let queue = await articles.queueSummary()
      cards.push(waitingCard('proofreading', routes.proofreading.index.href(), queue))
    }
    let outcome = cards.length === 0 ? 'nothing' : cards.map((card) => card.kind).join(', ')
    return { cards, outcome: `${outcome}; ${editor}, ${proofreader}` }
  }

  return createAction(routes.api.portal.waiting, (context) =>
    answerPortalWaiting(context.request, { answer, callers, now }),
  )
}
