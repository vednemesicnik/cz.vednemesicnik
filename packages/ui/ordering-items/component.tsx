import type { Handle, RemixNode } from 'remix/component'

import { OrderForm } from '../order-form/component.tsx'
import type { OrderMove } from '../public/order-marks.ts'
import { OrderRowDetail } from '../public/order-row-detail/component.tsx'
import { OrderRowLead } from '../public/order-row-lead/component.tsx'
import { OrderRowMoves } from '../public/order-row-moves/component.tsx'
import { OrderRowText } from '../public/order-row-text/component.tsx'
import { OrderRowTitle } from '../public/order-row-title/component.tsx'
import { OrderRow } from '../public/order-row/component.tsx'
import { movedText, placeText } from '../public/order-words.ts'
import { OrderingList } from '../public/ordering-list/component.tsx'

export type OrderedItem = {
  /** The address of the item's move. */
  action: string
  /** The id of the item's row, which the address after a drag names. */
  anchor: string
  /** The line under the name. */
  detail?: RemixNode
  id: string
  name: string
}

export type OrderingItemsProps = {
  /** Whether each item has _Na začátek_ too, for a list too long to climb place by place. */
  hasMoveToStart?: boolean
  /** The list's id. */
  id: string
  items: readonly OrderedItem[]
  /** What the list holds, for a screen reader. */
  label: string
  /** The move that brought the page here, the server kit's `takeMove()`. */
  move: OrderMove | null
}

/**
 * The items of an `OrderingList`, each with its grip, its place, its name and its `OrderForm`. After
 * a button focus is on that button of the same item, after a drag on the item's row; an item that
 * moved is on the tint of a change and a screen reader hears its new place. When the item is gone
 * (`isMovedItemGone()`), the page puts focus on the link that ends the ordering.
 */
export function OrderingItems(handle: Handle<OrderingItemsProps>) {
  return () => {
    let { hasMoveToStart, id: listId, items, label, move } = handle.props
    let seen = items.map(({ id }) => id)
    let total = items.length
    let movedIndex = items.findIndex(({ id }) => id === move?.id)
    let isMoved = move?.isDone === true && movedIndex !== -1

    return (
      <OrderingList
        id={listId}
        label={label}
        moved={isMoved ? movedText(items[movedIndex]!.name, movedIndex, total) : null}
      >
        {items.map(({ action, anchor, detail, name }, index) => {
          let by = index === movedIndex ? move?.by : undefined
          return (
            <OrderRow
              id={anchor}
              isChanged={isMoved && index === movedIndex}
              isFocused={by === 'drag'}
              isOrdered
            >
              <OrderRowLead position={index + 1} />
              <OrderRowText>
                <OrderRowTitle>{name}</OrderRowTitle>
                {detail === undefined ? null : <OrderRowDetail>{detail}</OrderRowDetail>}
              </OrderRowText>
              <OrderRowMoves>
                <OrderForm
                  action={action}
                  arrival={
                    by === undefined || by === 'drag'
                      ? undefined
                      : { direction: by, place: placeText(index, total) }
                  }
                  hasMoveToStart={hasMoveToStart}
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
