import { takeMove } from '@vednemesicnik/server-kit/order.server.ts'

import type { Person } from '../../../middleware/auth.server.ts'
import { Toasts } from '../../../middleware/toasts.server.ts'
import type { ToastMessage } from '../../../ui/toast/component.tsx'
import { driveView, type PageContext } from '../../issues/render.tsx'
import { sessionOf } from '../page-context.ts'
import { heldRolesOf, isOrdering } from './page-context.ts'
import { takeRoleChanged } from './role-mark.ts'
import { type RolesDialog, RolesPage } from './roles-page.tsx'

/** The roles in the web's order (`17a`), with a dialog over them where one was asked for. */
export async function renderRoles(
  context: PageContext,
  editor: Person,
  dialog?: RolesDialog,
  init?: ResponseInit,
): Promise<Response> {
  let [roles, driveAccount] = await Promise.all([heldRolesOf(context), driveView(context)])
  return context.render(
    <RolesPage
      dialog={dialog}
      driveAccount={driveAccount}
      isOrdering={isOrdering(context) && roles.length > 1}
      mark={takeRoleChanged(sessionOf(context))}
      move={takeMove(context)}
      person={editor}
      roles={roles}
      toasts={context.get(Toasts) as readonly ToastMessage[]}
    />,
    init,
  )
}
