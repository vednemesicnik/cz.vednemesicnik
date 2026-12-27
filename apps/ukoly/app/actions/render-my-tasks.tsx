import type { RemixNode } from 'remix/component'
import type { RequestContext } from 'remix/router'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { myTasks } from '../auth/membership.server.ts'
import type { Board } from '../data/boards.server.ts'
import { now } from '../domain/time.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import type { AppContext } from '../router.ts'
import { MyTasksPage } from './my-tasks-page.tsx'

/** _Moje úkoly_ (`16a`), once `membership()` has read them, or that page under a dialog. */
export async function renderMyTasks(
  context: Pick<RequestContext, 'get'> & Pick<AppContext, 'render'>,
  {
    boards,
    dialog,
    domain,
    isUnsettled,
    person,
    status = 200,
    toast,
  }: {
    /** The boards whose group the person is in. */
    boards: readonly Board[]
    dialog?: RemixNode
    /** Without the `@`. */
    domain: string
    /** Whether some board's group could not be checked. */
    isUnsettled: boolean
    person: SignedInPerson
    status?: number
    toast?: PageToast
  },
): Promise<Response> {
  return context.render(
    <MyTasksPage
      at={now()}
      boards={boards}
      dialog={dialog}
      domain={domain}
      isUnsettled={isUnsettled}
      person={person}
      tasks={myTasks(context)}
      toast={toast}
    />,
    { status },
  )
}
