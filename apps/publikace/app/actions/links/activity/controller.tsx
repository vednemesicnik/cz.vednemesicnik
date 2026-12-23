import { createController } from 'remix/router'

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

export type ActivityControllerOptions = {
  /** The association's domain, whose mailboxes the page sends people to. */
  domain: string
  now: () => Temporal.Instant
  origin: string
  rounds: ActivityRoundStore
  /** `ACTIVITY_LINK_SECRET`; `null` where the page does not exist, which answers 404. */
  secret: string | null
}

type LinkContext = {
  params: { key: string }
  render: (node: JSX.Element, init?: ResponseInit) => Response | Promise<Response>
}

/*
 * The address is all it takes to answer for somebody, so the page's own requests do not carry it in
 * `Referer`. The form then says `Origin: null`, which nothing under `/l/` reads.
 */
const HEADERS = { 'Referrer-Policy': 'no-referrer' }

const OTHER = { leave: 'stay', return: null, stay: 'leave' } as const

/**
 * The answer to the yearly question whether somebody is still in the newsroom (#1591). Opening the
 * link writes nothing, since mail filters open links too; the page's one button does, and its answer
 * leads back to the same address, which then draws how things stand. So the page works without a
 * script, and a second press finds the answer given.
 */
export default function createActivityController({
  domain,
  now,
  origin,
  rounds,
  secret,
}: ActivityControllerOptions) {
  let notFound = () => new Response('Not Found', { status: 404 })
  let shared = () => ({ domain, imageUrl: absoluteUrl(origin, requestAssets().shareImageHref) })

  /**
   * One page and one status for a token this app did not sign, an erased person and an answer that
   * something overtook, so that neither tells which it is (`22f`).
   */
  function unusable(context: LinkContext) {
    return context.render(<ActivityLinkUnusablePage {...shared()} />, {
      headers: HEADERS,
      status: 404,
    })
  }

  async function show(context: LinkContext, key: string, link: ActivityLink) {
    let view = await rounds.view(link, now())
    if (view === null) return unusable(context)
    let props = { ...shared(), answer: link.answer, view }
    switch (view.standing) {
      case 'closed':
        return unusable(context)
      case 'done':
        return context.render(<AnswerDonePage {...props} />, { headers: HEADERS })
      case 'expired':
        return context.render(<AnswerExpiredPage {...props} />, { headers: HEADERS, status: 410 })
      case 'waiting': {
        let other = OTHER[link.answer]
        let otherKey =
          other === null ? null : signActivityLink(key, { answer: other, roundId: link.roundId })
        return context.render(
          <AnswerWaitingPage
            {...props}
            action={routes.links.activity.answer.href({ key: context.params.key })}
            otherHref={
              otherKey === null ? null : routes.links.activity.show.href({ key: otherKey })
            }
          />,
          { headers: HEADERS },
        )
      }
    }
  }

  return createController(routes.links.activity, {
    actions: {
      async answer(context) {
        if (secret === null) return notFound()
        let link = readActivityLink(secret, context.params.key)
        if (link === null) return unusable(context as LinkContext)
        await rounds.answer(link, now())
        return new Response(null, {
          headers: {
            ...HEADERS,
            Location: routes.links.activity.show.href({ key: context.params.key }),
          },
          status: 303,
        })
      },

      show(context) {
        if (secret === null) return notFound()
        let link = readActivityLink(secret, context.params.key)
        if (link === null) return unusable(context as LinkContext)
        return show(context as LinkContext, secret, link)
      },
    },
  })
}
