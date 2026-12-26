import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { EnrolmentStore } from '../../../data/enrolments.server.ts'
import type { KindGroupStore } from '../../../data/kind-groups.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import { ENROLMENT_KIND } from '../../../domain/request-kinds.ts'
import { listedStateOf } from '../../../domain/request-state.ts'
import { now } from '../../../domain/time.ts'
import { queuePage } from '../requests/queue-page.ts'
import { queueViewOf } from '../requests/queue-view.ts'
import type { PageContext, RequestAccess } from '../requests/request-access.tsx'
import { EnrolmentListPage } from './list-page.tsx'
import { type EnrolmentDialog, EnrolmentRequestPage } from './request-page.tsx'

/**
 * The enrolments' queue and one of them (`22a`, `22b`), drawn at the addresses every kind shares,
 * and under the dialogs of the enrolment's own actions.
 */
export type EnrolmentPages = {
  list(context: PageContext): Promise<Response>
  /**
   * @param requestId An enrolment the person decides.
   * @param options.dialog The dialog over it, and the status the page answers with.
   */
  request(
    context: PageContext,
    requestId: string,
    options?: { dialog: EnrolmentDialog; status: 200 | 422 },
  ): Promise<Response>
}

export function createEnrolmentPages(dependencies: {
  access: RequestAccess
  enrolments: Pick<EnrolmentStore, 'find' | 'listByState'>
  kindGroups: Pick<KindGroupStore, 'all'>
  /** Žádosti's own address. */
  origin: string
  requests: Pick<RequestStore, 'countByState' | 'findVerified' | 'history'>
  /** Publikace's roster as a person opens it, or `null` where no roster is set. */
  rosterHref: string | null
}): EnrolmentPages {
  let { access, enrolments, kindGroups, origin, requests, rosterHref } = dependencies

  return {
    async list(context) {
      let state = listedStateOf(context.url.searchParams.get('state'))
      let [counts, listed, frame, groups] = await Promise.all([
        requests.countByState(ENROLMENT_KIND.id),
        enrolments.listByState(state),
        access.frameOf(context),
        kindGroups.all(),
      ])
      let queue = await queuePage(context, requests, {
        kind: ENROLMENT_KIND.id,
        listed,
        sinceOf: ({ since }) => since,
        state,
      })
      return context.render(
        <EnrolmentListPage
          at={now()}
          counts={counts}
          frame={frame}
          noticeTo={groups.get(ENROLMENT_KIND.id) ?? null}
          origin={origin}
          queue={queue}
        />,
      )
    },

    async request(context, requestId, options) {
      let [request, enrolment, history, frame] = await Promise.all([
        requests.findVerified(requestId),
        enrolments.find(requestId),
        requests.history(requestId),
        access.frameOf(context),
      ])
      if (request === null || enrolment === null) return access.notFound(context)
      return context.render(
        <EnrolmentRequestPage
          dialog={options?.dialog}
          enrolment={enrolment}
          frame={frame}
          history={history}
          request={request}
          rosterHref={rosterHref}
          toast={options === undefined ? takeToast(context) : undefined}
          view={queueViewOf(context)}
        />,
        { status: options?.status ?? 200 },
      )
    },
  }
}
