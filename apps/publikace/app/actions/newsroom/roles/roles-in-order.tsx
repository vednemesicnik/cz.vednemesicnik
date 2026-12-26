import type { Handle } from 'remix/component'

import { OrderingItems } from '@vednemesicnik/ui/ordering-items/component.tsx'
import type { OrderMove } from '@vednemesicnik/ui/public/order-marks.ts'
import { ROLES_TITLE } from '../../../domain/role-list.ts'
import type { RosterRole } from '../../../domain/roster.ts'
import { routes } from '../../../routes.ts'
import { roleAnchor } from './page-context.ts'

export type RolesInOrderProps = {
  move: OrderMove | null
  roles: readonly RosterRole[]
}

/** The roles being ordered (`17b`): each with its place, its heading on the web and its moves. */
export function RolesInOrder(handle: Handle<RolesInOrderProps>) {
  return () => {
    let { move, roles } = handle.props
    return (
      <OrderingItems
        id="roles-order"
        items={roles.map(({ id, name, webLabel }) => ({
          action: routes.newsroom.roles.move.href({ id }),
          anchor: roleAnchor(id),
          detail: webLabel,
          id,
          name,
        }))}
        label={ROLES_TITLE}
        move={move}
      />
    )
  }
}
