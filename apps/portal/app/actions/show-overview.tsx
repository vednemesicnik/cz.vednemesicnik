import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { membership } from '../auth/membership.server.ts'
import type { GuideStore } from '../data/guides.server.ts'
import type { LinkStore } from '../data/links.server.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { OverviewPage } from './overview-page.tsx'

/**
 * `/`, the overview: what the signed-in person's groups open, with their links and guides, asked again with
 * `?retry=1`.
 */
export function createShowOverviewAction({
  domain,
  guides,
  links,
}: {
  domain: string
  guides: GuideStore
  links: LinkStore
}) {
  return createAction(routes.home, {
    middleware: [requirePerson()],
    async handler(context) {
      let isRetry = context.url.searchParams.get('retry') === '1'
      return context.render(
        <OverviewPage
          domain={domain}
          guides={await guides.list()}
          links={await links.list()}
          membership={await membership(context, { retry: isRetry })}
          person={context.auth.identity}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
