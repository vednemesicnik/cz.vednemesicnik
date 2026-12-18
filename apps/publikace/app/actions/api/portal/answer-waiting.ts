import {
  readSignedAddress,
  SIGNED_ADDRESS_STATUS,
  type SignedAddressRefusal,
} from '@vednemesicnik/server-kit/signed-address.server.ts'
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

/** The largest body read; anything bigger is refused unread. */
export const WAITING_BODY_LIMIT = 4096

const HEADERS = { 'Cache-Control': 'no-store' }

function refuse(error: SignedAddressRefusal): Response {
  return Response.json({ error }, { headers: HEADERS, status: SIGNED_ADDRESS_STATUS[error] })
}

function cards(list: Record<string, unknown>[]): Response {
  return Response.json({ cards: list }, { headers: HEADERS })
}

/**
 * `POST /api/v1/portal/waiting`, Portál's question of what waits for an address
 * (`apps/portal/docs/architecture.md` § Sources). An editor-in-chief, by Publikace's own rule, is
 * told how the issue in progress stands: one `issue-progress` card with how many of its articles
 * are _Schváleno_ of how many there are, and a link to its detail. Anybody else, and anybody the
 * membership service cannot vouch for right now, is told nothing waits.
 *
 * The call is proved by an envelope signed with `SOURCE_SECRET_PORTAL`; without the secret the
 * path does not exist. The answer carries counts and a link, never a title or a name, and the log
 * names the caller and the outcome, never the address. No cookie is set.
 */
export function createAnswerWaitingAction(dependencies: PortalWaitingDependencies) {
  let { articles, callers, isEditor, issues, now, origin } = dependencies

  return createAction(routes.api.portal.waiting, async (context) => {
    if (callers.length === 0) return new Response('Not Found', { status: 404 })
    let asked = await readSignedAddress(context.request, callers, now(), WAITING_BODY_LIMIT)
    if (!asked.ok) {
      console.log(
        asked.caller === null
          ? `[portal] refused: ${asked.error}`
          : `[portal] ${asked.caller}: refused, ${asked.error}`,
      )
      return refuse(asked.error)
    }

    let standing = await isEditor(asked.email)
    if (standing !== 'editor') {
      console.log(`[portal] ${asked.caller}: nothing, ${standing}`)
      return cards([])
    }
    /* The list keeps each state newest first, so this is the newest active issue. */
    let issue = (await issues.list()).find((item) => issueState(item) === 'active')
    if (issue === undefined) {
      console.log(`[portal] ${asked.caller}: nothing, no issue in progress`)
      return cards([])
    }
    let count = (await articles.countsByIssue()).get(issue.id) ?? { approved: 0, total: 0 }
    console.log(`[portal] ${asked.caller}: the issue in progress`)
    return cards([
      {
        count: count.approved,
        href: absoluteUrl(origin, routes.issues.show.href({ name: issue.name })),
        kind: 'issue-progress',
        total: count.total,
      },
    ])
  })
}
