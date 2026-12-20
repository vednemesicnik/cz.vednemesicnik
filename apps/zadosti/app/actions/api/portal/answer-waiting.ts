import {
  answerPortalWaiting,
  type PortalAnswer,
  type PortalCard,
} from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import type { EnvelopeCaller } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { createAction } from 'remix/router'

import { type AccessRule, decidedKinds } from '../../../auth/access.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import type { RequestKind } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import { listHref } from '../../admin/requests/list-href.ts'
import { routes } from '../../../routes.ts'

export type PortalWaitingDependencies = {
  access: Pick<AccessRule, 'accessOf'>
  /** Portál, or nobody while `SOURCE_SECRET_PORTAL` is unset. */
  callers: readonly EnvelopeCaller[]
  kinds: readonly RequestKind[]
  /** `APP_ORIGIN`, which the card's link leads to and Portál checks it against. */
  origin: string
  requests: Pick<RequestStore, 'waitingSummary'>
}

/**
 * `POST /api/v1/portal/waiting`, Portál's question of what waits for an address
 * (`apps/portal/docs/architecture.md` § Sources). The address is told, for every kind of request
 * it decides by the access rule (`app/auth/access.server.ts`) and Portál has a card for, how many
 * of that kind are _Čeká_, since when the oldest waits and where its queue is, with a count of 0
 * when none waits. A kind it does not decide, or whose group could not be asked, has no card, so
 * nothing of a queue reaches anybody outside its group.
 *
 * The call, its refusals and the log are the server kit's (`answerPortalWaiting`); the card
 * carries a count, a time and a link, never an applicant's name, address or message.
 */
export function createAnswerWaitingAction(dependencies: PortalWaitingDependencies) {
  let { access, callers, kinds, origin, requests } = dependencies

  async function answer(email: string): Promise<PortalAnswer> {
    let decided = decidedKinds(await access.accessOf(email), kinds).filter(
      (kind) => kind.portalCard !== null,
    )
    if (decided.length === 0) return { cards: [], outcome: 'nothing, decides no queue' }
    let cards: PortalCard[] = []
    let counts: string[] = []
    for (let kind of decided) {
      let { count, oldestAt } = await requests.waitingSummary(kind.id)
      cards.push({
        count,
        href: new URL(listHref({ kind: kind.id, state: 'waiting' }), origin).href,
        kind: kind.portalCard ?? kind.id,
        ...(oldestAt === null ? {} : { oldestAt: oldestAt.toString() }),
      })
      counts.push(`${kind.id} ${count} waiting`)
    }
    return { cards, outcome: counts.join(', ') }
  }

  return createAction(routes.api.portal.waiting, (context) =>
    answerPortalWaiting(context.request, { answer, callers, now }),
  )
}
