import { createController } from 'remix/router'

import type { ChooseAccountCookie, SignedInUntilCookie } from '../auth/session.server.ts'
import type { BoardStore } from '../data/boards.server.ts'
import type { TaskStore } from '../data/tasks.server.ts'
import { routes } from '../routes.ts'
import { createShowArchiveAction } from './show-archive.tsx'
import { createShowBoardAction } from './show-board.ts'
import { createShowMyTasksAction } from './show-my-tasks.ts'
import { createShowOverviewAction } from './show-overview.tsx'
import { createShowSignInAction } from './show-sign-in.tsx'
import { createSignOutAction } from './sign-out.ts'

export type HomeControllerDependencies = {
  boards: BoardStore
  chooseAccount: ChooseAccountCookie
  /** Without the `@`. */
  domain: string
  signedInUntil: SignedInUntilCookie
  tasks: TaskStore
}

/**
 * `/`, the overview, _Moje úkoly_, a board with its archive, and the sign-in (`10a`) and sign-out around them.
 * Google's sign-in and its return have a controller of their own (`google/controller.tsx`), Settings
 * too.
 */
export default function createHomeController({
  boards,
  chooseAccount,
  domain,
  signedInUntil,
  tasks,
}: HomeControllerDependencies) {
  return createController(routes, {
    actions: {
      archive: createShowArchiveAction({ boards, tasks }),
      board: createShowBoardAction({ boards, tasks }),
      home: createShowOverviewAction({ domain, tasks }),
      my: createShowMyTasksAction({ domain }),
      signIn: createShowSignInAction({ domain }),
      signOut: createSignOutAction({ chooseAccount, signedInUntil }),
    },
  })
}
