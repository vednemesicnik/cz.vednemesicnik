import { createAction } from 'remix/router'

import { requestAssets } from '../../../assets.ts'
import {
  type ActivityLink,
  readActivityLink,
  signActivityLink,
} from '../../../auth/activity-link.server.ts'
import type { ActivityRoundStore } from '../../../data/activity-rounds.server.ts'
import { absoluteUrl } from '../../../domain/link.ts'
import { routes } from '../../../routes.ts'
import {
  ActivityLinkUnusablePage,
  AnswerDonePage,
  AnswerExpiredPage,
  AnswerWaitingPage,
} from './page.tsx'

export type ActivityAnswerOptions = {
  /** The association's domain, whose mailboxes the page sends people to. */
  domain: string
  now: () => Temporal.Instant
  origin: string
  rounds: ActivityRoundStore
  /** `ACTIVITY_LINK_SECRET`; `null` where the page does not exist, which answers 404. */
  secret: string | null
}

type Render = (node: JSX.Element, init?: ResponseInit) => Response | Promise<Response>

/*
 * The address is all it takes to answer for somebody, so the page's own requests do not carry it in
 * `Referer`. The form then says `Origin: null`, which nothing under `/l/` reads.
 */
const HEADERS = { 'Referrer-Policy': 'no-referrer' }

const OTHER = { leave: 'stay', return: null, stay: 'leave' } as const

function notFound(): Response {
  return new Response('Not Found', { status: 404 })
}

function shared({ domain, origin }: ActivityAnswerOptions) {
  return { domain, imageUrl: absoluteUrl(origin, requestAssets().shareImageHref) }
}

/**
 * One page and one status for a token this app did not sign, an erased person and an answer that
 * something overtook, so that neither tells which it is (`22f`).
 */
function unusable(render: Render, options: ActivityAnswerOptions) {
  return render(<ActivityLinkUnusablePage {...shared(options)} />, {
    headers: HEADERS,
    status: 404,
  })
}

/** The page's address for the other answer to the same question; a return has none. */
function otherHref(secret: string, { answer, roundId }: ActivityLink): string | null {
  let other = OTHER[answer]
  if (other === null) return null
  return routes.links.activity.show.href({
    key: signActivityLink(secret, { answer: other, roundId }),
  })
}

/** `GET /l/{key}/activity`: how the answer stands. It writes nothing, since mail filters open links too. */
export function showAnswerAction(options: ActivityAnswerOptions) {
  return createAction(routes.links.activity.show, async ({ params, render }) => {
    let { now, rounds, secret } = options
    if (secret === null) return notFound()
    let link = readActivityLink(secret, params.key)
    let view = link === null ? null : await rounds.view(link, now())
    if (link === null || view === null) return unusable(render, options)
    let props = { ...shared(options), answer: link.answer, view }
    switch (view.standing) {
      case 'closed':
        return unusable(render, options)
      case 'done':
        return render(<AnswerDonePage {...props} />, { headers: HEADERS })
      case 'expired':
        return render(<AnswerExpiredPage {...props} />, { headers: HEADERS, status: 410 })
      case 'waiting':
        return render(
          <AnswerWaitingPage
            {...props}
            action={routes.links.activity.answer.href({ key: params.key })}
            otherHref={otherHref(secret, link)}
          />,
          { headers: HEADERS },
        )
    }
  })
}

/**
 * `POST /l/{key}/activity`: the page's one button. It leads back to the same address, which then
 * draws how things stand, so the page works without a script and a second press finds the answer
 * given.
 */
export function answerAction(options: ActivityAnswerOptions) {
  return createAction(routes.links.activity.answer, async ({ params, render }) => {
    let { now, rounds, secret } = options
    if (secret === null) return notFound()
    let link = readActivityLink(secret, params.key)
    if (link === null) return unusable(render, options)
    await rounds.answer(link, now())
    return new Response(null, {
      headers: { ...HEADERS, Location: routes.links.activity.show.href({ key: params.key }) },
      status: 303,
    })
  })
}
