import type { Handle } from 'remix/component'

import { OrderForm } from '@vednemesicnik/ui/order-form/component.tsx'
import { OrderRowDetail } from '@vednemesicnik/ui/public/order-row-detail/component.tsx'
import { OrderRowLead } from '@vednemesicnik/ui/public/order-row-lead/component.tsx'
import { OrderRowMoves } from '@vednemesicnik/ui/public/order-row-moves/component.tsx'
import { OrderRowText } from '@vednemesicnik/ui/public/order-row-text/component.tsx'
import { OrderRowTitle } from '@vednemesicnik/ui/public/order-row-title/component.tsx'
import { OrderRow } from '@vednemesicnik/ui/public/order-row/component.tsx'
import { movedText, placeText } from '@vednemesicnik/ui/public/order-words.ts'
import { OrderingList } from '@vednemesicnik/ui/public/ordering-list/component.tsx'
import { ROLES_TITLE } from '../../../domain/role-list.ts'
import type { RosterRole } from '../../../domain/roster.ts'
import { routes } from '../../../routes.ts'
import { roleAnchor } from './page-context.ts'
import type { RoleMark } from './role-mark.ts'

export type RolesInOrderProps = {
  mark: RoleMark | null
  roles: readonly RosterRole[]
}

/** The roles being ordered (`17b`): each with its place, its heading on the web and its moves. */
export function RolesInOrder(handle: Handle<RolesInOrderProps>) {
  return () => {
    let { mark, roles } = handle.props
    let seen = roles.map(({ id }) => id)
    let total = roles.length
    let markedIndex = roles.findIndex(({ id }) => id === mark?.id)
    let isMoved = mark?.move?.isDone === true && markedIndex !== -1

    return (
      <OrderingList
        id="roles-order"
        label={ROLES_TITLE}
        moved={isMoved ? movedText(roles[markedIndex]!.name, markedIndex, total) : null}
      >
        {roles.map(({ id, name, webLabel }, index) => {
          let by = index === markedIndex ? mark?.move?.by : undefined
          return (
            <OrderRow
              id={roleAnchor(id)}
              isChanged={isMoved && index === markedIndex}
              isFocused={by === 'drag'}
              isOrdered
            >
              <OrderRowLead position={index + 1} />
              <OrderRowText>
                <OrderRowTitle>{name}</OrderRowTitle>
                <OrderRowDetail>{webLabel}</OrderRowDetail>
              </OrderRowText>
              <OrderRowMoves>
                <OrderForm
                  action={routes.newsroom.roles.move.href({ id })}
                  arrival={
                    by === 'up' || by === 'down'
                      ? { direction: by, place: placeText(index, total) }
                      : undefined
                  }
                  isDragged
                  isFirst={index === 0}
                  isLast={index === total - 1}
                  name={name}
                  seen={seen}
                />
              </OrderRowMoves>
            </OrderRow>
          )
        })}
      </OrderingList>
    )
  }
}
