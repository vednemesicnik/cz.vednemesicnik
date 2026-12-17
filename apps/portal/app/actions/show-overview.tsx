import { createAction } from 'remix/router'

import { membership } from '../auth/membership.server.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { OverviewPage } from './overview-page.tsx'

/** `/`, the overview: what the signed-in person's groups open, asked again with `?retry=1`. */
export function createShowOverviewAction({ domain }: { domain: string }) {
  return createAction(routes.home, {
    middleware: [requirePerson()],
    async handler(context) {
      let isRetry = context.url.searchParams.get('retry') === '1'
      return context.render(
        <OverviewPage
          domain={domain}
          membership={await membership(context, { retry: isRetry })}
          person={context.auth.identity}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
