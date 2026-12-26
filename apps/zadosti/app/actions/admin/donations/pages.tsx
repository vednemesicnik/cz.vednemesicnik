import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { DonationStore } from '../../../data/donations.server.ts'
import type { KindGroupStore } from '../../../data/kind-groups.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import { donationsMailbox } from '../../../domain/mailboxes.ts'
import { DONATION_KIND } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import { queuePage } from '../requests/queue-page.ts'
import { queueViewOf } from '../requests/queue-view.ts'
import type { PageContext, RequestAccess } from '../requests/request-access.tsx'
import { DonationListPage } from './list-page.tsx'
import { type DonationDialog, DonationRequestPage } from './request-page.tsx'

/**
 * The donations' queue and one request of it (`21a`, `21b`), drawn at the addresses every kind
 * shares, and under the dialogs of the donation's own actions.
 */
export type DonationPages = {
  list(context: PageContext): Promise<Response>
  /**
   * @param requestId A donation request the person decides.
   * @param options.dialog The dialog over it, and the status the page answers with.
   */
  request(
    context: PageContext,
    requestId: string,
    options?: { dialog: DonationDialog; status: 200 | 422 },
  ): Promise<Response>
}

export function createDonationPages(dependencies: {
  access: RequestAccess
  /** The association's domain, without the `@`. */
  domain: string
  donations: Pick<DonationStore, 'find' | 'listWaiting'>
  kindGroups: Pick<KindGroupStore, 'all'>
  /** Žádosti's own address. */
  origin: string
  requests: Pick<RequestStore, 'findVerified' | 'history'>
}): DonationPages {
  let { access, domain, donations, kindGroups, origin, requests } = dependencies

  return {
    async list(context) {
      let [listed, frame, groups] = await Promise.all([
        donations.listWaiting(),
        access.frameOf(context),
        kindGroups.all(),
      ])
      let queue = await queuePage(context, requests, {
        kind: DONATION_KIND.id,
        listed,
        sinceOf: ({ verifiedAt }) => verifiedAt,
        state: 'waiting',
      })
      return context.render(
        <DonationListPage
          at={now()}
          frame={frame}
          noticeTo={groups.get(DONATION_KIND.id) ?? null}
          origin={origin}
          queue={queue}
          toast={takeToast(context)}
        />,
      )
    },

    async request(context, requestId, options) {
      let [request, donation, history, frame] = await Promise.all([
        requests.findVerified(requestId),
        donations.find(requestId),
        requests.history(requestId),
        access.frameOf(context),
      ])
      /* Decided in another window since the action read it. */
      if (request === null || donation === null) return access.notFound(context)
      return context.render(
        <DonationRequestPage
          dialog={options?.dialog}
          donation={donation}
          frame={frame}
          history={history}
          mailbox={donationsMailbox(domain)}
          request={request}
          view={queueViewOf(context)}
        />,
        { status: options?.status ?? 200 },
      )
    },
  }
}
