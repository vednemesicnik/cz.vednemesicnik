import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { membership } from '../auth/membership.server.ts'
import type { LinkStore } from '../data/links.server.ts'
import { now } from '../domain/time.ts'
import { requirePerson } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import type { WaitingFor } from '../sources/waiting.server.ts'
import { OverviewPage } from './overview-page.tsx'

/**
 * `/`, the overview: what the sources say waits for the signed-in person, and what their groups
 * open, with their links, the groups asked again with `?retry=1`.
 */
export function createShowOverviewAction({
  domain,
  links,
  waitingFor,
}: {
  domain: string
  links: LinkStore
  waitingFor: WaitingFor
}) {
  return createAction(routes.home, {
    middleware: [requirePerson()],
    async handler(context) {
      let isRetry = context.url.searchParams.get('retry') === '1'
      let person = context.auth.identity
      let [sourceCards, groups] = await Promise.all([
        waitingFor(person.email),
        membership(context, { retry: isRetry }),
      ])
      return context.render(
        <OverviewPage
          at={now()}
          domain={domain}
          links={await links.list()}
          membership={groups}
          person={person}
          sourceCards={sourceCards}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
