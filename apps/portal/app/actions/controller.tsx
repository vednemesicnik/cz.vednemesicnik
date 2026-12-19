import { createController } from 'remix/router'

import type { ChooseAccountCookie, SignedInUntilCookie } from '../auth/session.server.ts'
import type { LinkStore } from '../data/links.server.ts'
import { routes } from '../routes.ts'
import type { WaitingFor } from '../sources/waiting.server.ts'
import { createShowOverviewAction } from './show-overview.tsx'
import { createShowSignInAction } from './show-sign-in.tsx'
import { createSignOutAction } from './sign-out.ts'

export type HomeControllerDependencies = {
  chooseAccount: ChooseAccountCookie
  /** Without the `@`. */
  domain: string
  links: LinkStore
  signedInUntil: SignedInUntilCookie
  waitingFor: WaitingFor
}

/**
 * `/`, the overview, and the sign-in (`10a`) and sign-out around it. Google's sign-in and its
 * return have a controller of their own (`google/controller.tsx`), Settings too.
 */
export default function createHomeController({
  chooseAccount,
  domain,
  links,
  signedInUntil,
  waitingFor,
}: HomeControllerDependencies) {
  return createController(routes, {
    actions: {
      home: createShowOverviewAction({ domain, links, waitingFor }),
      signIn: createShowSignInAction({ domain }),
      signOut: createSignOutAction({ chooseAccount, signedInUntil }),
    },
  })
}
