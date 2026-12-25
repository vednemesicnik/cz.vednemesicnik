import { redirect } from 'remix/response/redirect'
import { flashToast, type PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import { listHref } from '../requests/list-href.ts'
import type { PageContext } from '../requests/request-access.tsx'

/** To the applications' queue, where the report is the only trace of one that is gone. */
export function backToQueue(context: PageContext, toast: PageToast): Response {
  flashToast(context, toast)
  return redirect(listHref({ kind: MEMBERSHIP_KIND.id, state: 'waiting' }), 303)
}
