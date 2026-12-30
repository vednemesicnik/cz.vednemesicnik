import {
  answerPortalWaiting,
  type PortalAnswer,
} from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import type { EnvelopeCaller } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import type { PeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { createAction } from 'remix/router'

import type { MeetingStore } from '../../../data/meetings.server.ts'
import { portalWaiting } from '../../../domain/overview.ts'
import { routes } from '../../../routes.ts'

export type PortalWaitingDependencies = {
  /** Portál, or nobody while `SOURCE_SECRET_PORTAL` is unset. */
  callers: readonly EnvelopeCaller[]
  meetings: Pick<MeetingStore, 'current'>
  now: () => Temporal.Instant
  /** `APP_ORIGIN`, which the card's link leads to and Portál checks it against. */
  origin: string
  people: Pick<PeopleStore, 'find'>
}

/**
 * `POST /api/v1/portal/waiting`, Portál's question of what waits for an address
 * (`apps/portal/docs/architecture.md` § Sources). Schůzky answers with one `meetings` card: how
 * many meetings wait for the address, the number beside _Schůzky_ in its own panel (a vote, also
 * on a date added since, or a date for the organiser to pick), the nearest last day of voting
 * among them, and a link to the overview, which lists them under _Čeká na vás_. Somebody with
 * nothing waiting gets a card of 0; somebody Schůzky keeps no sign-in of and finds in no current
 * meeting, an empty list.
 *
 * The call, its refusals and the log are the server kit's (`answerPortalWaiting`). The answer is
 * read from the database alone, never from Google, and carries counts, a day and a link, never a
 * meeting's title, its dates, its invitees or their votes.
 */
export function createAnswerWaitingAction(dependencies: PortalWaitingDependencies) {
  let { callers, meetings, now, origin, people } = dependencies
  let href = new URL(routes.home.href(), origin).href

  async function answer(email: string): Promise<PortalAnswer> {
    let summaries = await meetings.current(email, now())
    if (summaries.length === 0 && (await people.find(email)) === null) {
      return { cards: [], outcome: 'nothing, unknown address' }
    }
    let { count, dueOn } = portalWaiting(summaries, email)
    return {
      cards: [
        { count, ...(dueOn === null ? {} : { dueOn: dueOn.toString() }), href, kind: 'meetings' },
      ],
      outcome: count === 0 ? 'nothing waits' : 'meetings waiting',
    }
  }

  return createAction(routes.api.portal.waiting, (context) =>
    answerPortalWaiting(context.request, { answer, callers, now }),
  )
}
