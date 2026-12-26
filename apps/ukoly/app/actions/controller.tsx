import { createController } from 'remix/router'

import type { ChooseAccountCookie, SignedInUntilCookie } from '../auth/session.server.ts'
import type { BoardStore } from '../data/boards.server.ts'
import { routes } from '../routes.ts'
import { createShowBoardAction } from './show-board.tsx'
import { createShowOverviewAction } from './show-overview.tsx'
import { createShowSignInAction } from './show-sign-in.tsx'
import { createSignOutAction } from './sign-out.ts'

export type HomeControllerDependencies = {
  boards: BoardStore
  chooseAccount: ChooseAccountCookie
  /** Without the `@`. */
  domain: string
  signedInUntil: SignedInUntilCookie
}

/**
 * `/`, the overview, a board, and the sign-in (`10a`) and sign-out around them. Google's sign-in
 * and its return have a controller of their own (`google/controller.tsx`), Settings too.
 */
export default function createHomeController({
  boards,
  chooseAccount,
  domain,
  signedInUntil,
}: HomeControllerDependencies) {
  return createController(routes, {
    actions: {
      board: createShowBoardAction({ boards }),
      home: createShowOverviewAction({ domain }),
      signIn: createShowSignInAction({ domain }),
      signOut: createSignOutAction({ chooseAccount, signedInUntil }),
    },
  })
}
