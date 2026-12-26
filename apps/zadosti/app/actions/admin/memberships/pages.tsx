import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { KindGroupStore } from '../../../data/kind-groups.server.ts'
import type { MembershipStore } from '../../../data/memberships.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import type { MembershipAdmissions } from '../../../membership/membership-admissions.server.ts'
import { isAdministrator } from '../../../middleware/auth.server.ts'
import { queuePage } from '../requests/queue-page.ts'
import { queueViewOf } from '../requests/queue-view.ts'
import type { PageContext, RequestAccess } from '../requests/request-access.tsx'
import { MembershipListPage } from './list-page.tsx'
import { type MembershipDialog, MembershipRequestPage } from './request-page.tsx'

/**
 * Whether an admission can be written to Google, and who can help while it cannot: the
 * administrator, or `null` for the administrator themselves.
 */
export type Readiness = { administrator: string | null; isReady: boolean }

/**
 * The queue of applications for membership and one of them (`23a`, `23b`), drawn at the addresses
 * every kind shares.
 */
export type MembershipPages = {
  list(context: PageContext): Promise<Response>
  /**
   * @param requestId An application the person decides.
   * @param options.dialog The dialog over it, with the status of the page it stands on.
   */
  request(
    context: PageContext,
    requestId: string,
    options?: { dialog: MembershipDialog; status: 200 | 422 },
  ): Promise<Response>
}

export function createMembershipPages(dependencies: {
  access: RequestAccess
  /** The administrator, from the deployment. */
  adminEmail: string
  admissions: Pick<MembershipAdmissions, 'isReady' | 'sheetHref' | 'store'>
  kindGroups: Pick<KindGroupStore, 'all'>
  memberships: Pick<MembershipStore, 'find' | 'findScan'>
  /** Žádosti's own address. */
  origin: string
  requests: Pick<RequestStore, 'findVerified' | 'history' | 'listByState'>
}): MembershipPages {
  let { access, adminEmail, admissions, kindGroups, memberships, origin, requests } = dependencies

  return {
    async list(context) {
      let [listed, frame, groups, standings] = await Promise.all([
        requests.listByState(MEMBERSHIP_KIND.id, 'waiting'),
        access.frameOf(context),
        kindGroups.all(),
        admissions.store.standings(),
      ])
      let queue = await queuePage(context, requests, {
        kind: MEMBERSHIP_KIND.id,
        listed,
        sinceOf: ({ verifiedAt }) => verifiedAt,
        state: 'waiting',
      })
      return context.render(
        <MembershipListPage
          at={now()}
          frame={frame}
          noticeTo={groups.get(MEMBERSHIP_KIND.id) ?? null}
          origin={origin}
          queue={queue}
          sheetHref={admissions.sheetHref}
          standings={standings}
          toast={takeToast(context)}
        />,
      )
    },

    async request(context, requestId, options) {
      let [request, membership, scan, history, frame, admission, isReady] = await Promise.all([
        requests.findVerified(requestId),
        memberships.find(requestId),
        memberships.findScan(requestId),
        requests.history(requestId),
        access.frameOf(context),
        admissions.store.find(requestId),
        admissions.isReady(),
      ])
      if (request === null || membership === null || scan === null) return access.notFound(context)
      return context.render(
        <MembershipRequestPage
          admission={admission}
          dialog={options?.dialog}
          frame={frame}
          history={history}
          membership={membership}
          readiness={{ administrator: isAdministrator(context) ? null : adminEmail, isReady }}
          request={request}
          scan={scan}
          sheetHref={admissions.sheetHref}
          toast={options === undefined ? takeToast(context) : undefined}
          view={queueViewOf(context)}
        />,
        { status: options?.status ?? 200 },
      )
    },
  }
}
