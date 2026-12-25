import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { KindGroupStore } from '../../../data/kind-groups.server.ts'
import type { MembershipStore } from '../../../data/memberships.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import type { PageContext, RequestAccess } from '../requests/request-access.tsx'
import { MembershipListPage } from './list-page.tsx'
import { type MembershipDialog, MembershipRequestPage } from './request-page.tsx'

/**
 * The queue of applications for membership and one of them (`23a`, `23b`), drawn at the addresses
 * every kind shares.
 */
export type MembershipPages = {
  list(context: PageContext): Promise<Response>
  /**
   * @param requestId An application the person decides.
   * @param options.dialog The dialog over it.
   */
  request(
    context: PageContext,
    requestId: string,
    options?: { dialog: MembershipDialog },
  ): Promise<Response>
}

export function createMembershipPages(dependencies: {
  access: RequestAccess
  kindGroups: Pick<KindGroupStore, 'all'>
  memberships: Pick<MembershipStore, 'find' | 'findScan'>
  requests: Pick<RequestStore, 'findVerified' | 'history' | 'listByState'>
}): MembershipPages {
  let { access, kindGroups, memberships, requests } = dependencies

  return {
    async list(context) {
      let [listed, frame, groups] = await Promise.all([
        requests.listByState(MEMBERSHIP_KIND.id, 'waiting'),
        access.frameOf(context),
        kindGroups.all(),
      ])
      return context.render(
        <MembershipListPage
          applications={listed}
          at={now()}
          frame={frame}
          noticeTo={groups.get(MEMBERSHIP_KIND.id) ?? null}
          toast={takeToast(context)}
        />,
      )
    },

    async request(context, requestId, options) {
      let [request, membership, scan, history, frame] = await Promise.all([
        requests.findVerified(requestId),
        memberships.find(requestId),
        memberships.findScan(requestId),
        requests.history(requestId),
        access.frameOf(context),
      ])
      if (request === null || membership === null || scan === null) return access.notFound(context)
      return context.render(
        <MembershipRequestPage
          dialog={options?.dialog}
          frame={frame}
          history={history}
          membership={membership}
          request={request}
          scan={scan}
        />,
      )
    },
  }
}
