import {
  answerPortalWaiting,
  type PortalAnswer,
  type PortalCard,
} from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import type { EnvelopeCaller } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { createAction } from 'remix/router'

import type { AdministratorStore } from '../../../data/administrators.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import { now } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'

export type PortalWaitingDependencies = {
  administrators: Pick<AdministratorStore, 'find'>
  /** Portál, or nobody while `SOURCE_SECRET_PORTAL` is unset. */
  callers: readonly EnvelopeCaller[]
  /** `APP_ORIGIN`, which the card's link leads to and Portál checks it against. */
  origin: string
  requests: Pick<RequestStore, 'waitingSummary'>
}

/**
 * `POST /api/v1/portal/waiting`, Portál's question of what waits for an address
 * (`apps/portal/docs/architecture.md` § Sources). The administrator `ADMIN_EMAIL` lists is told
 * how many requests are _Čeká_, since when the oldest waits and where the list is: one `requests`
 * card, with a count of 0 when none waits. Anybody else is told nothing waits. The administrator
 * is read from the database, so the answer never waits on Google.
 *
 * The call, its refusals and the log are the server kit's (`answerPortalWaiting`); the card
 * carries a count, a time and a link, never an applicant's name, address or message.
 */
export function createAnswerWaitingAction(dependencies: PortalWaitingDependencies) {
  let { administrators, callers, origin, requests } = dependencies

  async function answer(email: string): Promise<PortalAnswer> {
    if ((await administrators.find(email)) === null) {
      return { cards: [], outcome: 'nothing, not-administrator' }
    }
    let { count, oldestAt } = await requests.waitingSummary()
    let card: PortalCard = {
      count,
      href: new URL(routes.admin.requests.index.href(), origin).href,
      kind: 'requests',
      ...(oldestAt === null ? {} : { oldestAt: oldestAt.toString() }),
    }
    return { cards: [card], outcome: `${count} waiting` }
  }

  return createAction(routes.api.portal.waiting, (context) =>
    answerPortalWaiting(context.request, { answer, callers, now }),
  )
}
