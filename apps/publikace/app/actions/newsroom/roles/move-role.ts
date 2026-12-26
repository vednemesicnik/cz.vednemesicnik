import { backToOrder, moveOf } from '@vednemesicnik/server-kit/order.server.ts'
import { rowIdParam } from '@vednemesicnik/server-kit/settings-change.server.ts'

import { ORDER_CHANGED_TOAST } from '../../../domain/role-list.ts'
import { flashToast } from '../../../middleware/toasts.server.ts'
import { routes } from '../../../routes.ts'
import { editorAction } from '../../issues/editor-action.ts'
import { roleLost } from '../page-context.ts'
import { ORDER_ROLES_HREF, roleAnchor, roleStoreOf } from './page-context.ts'

/*
 * One move in the order mode (`17b`), by a button or a drag, from the order the page showed. When
 * another administrator moved, added or removed a role first, nothing moves and the mode shows the
 * present order. It always comes back to the mode, at the role.
 */
export const moveRoleAction = editorAction(routes.newsroom.roles.move, async (context) => {
  if (!context.auth.identity.isAdmin) return roleLost(context)
  let id = rowIdParam(context.params.id)
  let move = moveOf(context)
  if (id === null || move === null) return new Response('Bad Request', { status: 400 })

  let { kind } = await roleStoreOf(context).move({ ...move, id })
  if (kind === 'changed-meanwhile') flashToast(context, ORDER_CHANGED_TOAST, 'error')
  return backToOrder(context, {
    anchor: roleAnchor(id),
    href: ORDER_ROLES_HREF,
    id,
    isRefused: kind === 'changed-meanwhile',
    move,
  })
})
