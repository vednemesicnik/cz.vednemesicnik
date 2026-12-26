import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { membership } from '../auth/membership.server.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { OverviewPage } from './overview-page.tsx'

/** `/`, the overview: the boards of the signed-in person's groups. */
export function createShowOverviewAction({ domain }: { domain: string }) {
  return createAction(routes.home, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      return context.render(
        <OverviewPage
          domain={domain}
          membership={await membership(context, person)}
          person={person}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
