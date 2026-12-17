import { createController } from 'remix/router'

import type { SignedInUntilCookie } from '../auth/session.server.ts'
import { routes } from '../routes.ts'
import { createShowOverviewAction } from './show-overview.tsx'
import { createShowSignInAction } from './show-sign-in.tsx'
import { createSignOutAction } from './sign-out.ts'

export type HomeControllerDependencies = {
  /** Without the `@`. */
  domain: string
  signedInUntil: SignedInUntilCookie
}

/**
 * `/`, the overview, and the sign-in (`10a`) and sign-out around it. Google's sign-in and its
 * return have a controller of their own (`google/controller.tsx`), Settings too.
 */
export default function createHomeController({
  domain,
  signedInUntil,
}: HomeControllerDependencies) {
  return createController(routes, {
    actions: {
      home: createShowOverviewAction({ domain }),
      signIn: createShowSignInAction({ domain }),
      signOut: createSignOutAction({ signedInUntil }),
    },
  })
}
