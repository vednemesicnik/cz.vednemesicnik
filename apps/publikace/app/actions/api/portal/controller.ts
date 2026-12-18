import { readCappedText } from '@vednemesicnik/server-kit/capped-body.server.ts'
import {
  type EnvelopeCaller,
  verifyEnvelope,
} from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { createController } from 'remix/router'

import type { EditorStandingCheck } from '../../../auth/editor-standing.server.ts'
import type { ArticleStore } from '../../../data/articles.server.ts'
import type { IssueStore } from '../../../data/issues.server.ts'
import { normalizeEmail } from '../../../domain/access.ts'
import { issueState } from '../../../domain/issue.ts'
import { absoluteUrl } from '../../../domain/link.ts'
import { routes } from '../../../routes.ts'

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

type Refusal = 'invalid_payload' | 'invalid_signature' | 'too_large'

const REFUSAL_STATUS: Record<Refusal, number> = {
  invalid_payload: 400,
  invalid_signature: 401,
  too_large: 413,
}

const HEADERS = { 'Cache-Control': 'no-store' }

function refuse(error: Refusal): Response {
  return Response.json({ error }, { headers: HEADERS, status: REFUSAL_STATUS[error] })
}

function cards(list: Record<string, unknown>[]): Response {
  return Response.json({ cards: list }, { headers: HEADERS })
}

/** The asked address, or `null` when the signed payload is not `{ "email": "…" }`. */
function askedAddress(payload: string): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(payload)
  } catch {
    return null
  }
  let email = (parsed as Record<string, unknown> | null)?.['email']
  if (typeof email !== 'string') return null
  let address = normalizeEmail(email)
  return /^[^@\s]+@[^@\s]+$/.test(address) ? address : null
}

export default function createPortalWaitingController(dependencies: PortalWaitingDependencies) {
  let { articles, callers, isEditor, issues, now, origin } = dependencies

  return createController(routes.api.portal, {
    actions: {
      async waiting(context) {
        if (callers.length === 0) return new Response('Not Found', { status: 404 })
        let body = await readCappedText(context.request, WAITING_BODY_LIMIT)
        if (body === null) {
          console.log('[portal] refused: too_large')
          return refuse('too_large')
        }
        let envelope = verifyEnvelope(body, callers, now())
        if (!envelope.ok) {
          console.log('[portal] refused: invalid_signature')
          return refuse('invalid_signature')
        }
        let address = askedAddress(envelope.payload)
        if (address === null) {
          console.log(`[portal] ${envelope.caller}: refused, invalid_payload`)
          return refuse('invalid_payload')
        }

        let standing = await isEditor(address)
        if (standing !== 'editor') {
          console.log(`[portal] ${envelope.caller}: nothing, ${standing}`)
          return cards([])
        }
        /* The list keeps each state newest first, so this is the newest active issue. */
        let issue = (await issues.list()).find((item) => issueState(item) === 'active')
        if (issue === undefined) {
          console.log(`[portal] ${envelope.caller}: nothing, no issue in progress`)
          return cards([])
        }
        let count = (await articles.countsByIssue()).get(issue.id) ?? { approved: 0, total: 0 }
        console.log(`[portal] ${envelope.caller}: the issue in progress`)
        return cards([
          {
            count: count.approved,
            href: absoluteUrl(origin, routes.issues.show.href({ name: issue.name })),
            kind: 'issue-progress',
            total: count.total,
          },
        ])
      },
    },
  })
}
