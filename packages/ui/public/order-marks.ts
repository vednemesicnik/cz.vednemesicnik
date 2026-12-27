/* What `OrderDrag` finds the parts of an `OrderingList` by, spread onto the elements they mark. */

export const ORDER_GRIP_ATTRIBUTE = 'data-order-grip'
export const ORDER_GRIP_MARK = { [ORDER_GRIP_ATTRIBUTE]: '' }

/** The number of a row's place, which follows a drag. */
export const ORDER_POSITION_ATTRIBUTE = 'data-order-position'
export const ORDER_POSITION_MARK = { [ORDER_POSITION_ATTRIBUTE]: '' }

/** The hidden field of an `OrderForm` for the place a drag ended at, empty for a press of a button. */
export const ORDER_PLACE_FIELD = 'to'

/** The buttons of an item in a list being ordered: _Níž_, _Na začátek_ and _Výš_. */
export type OrderDirection = 'down' | 'top' | 'up'

/** By which button an item was to move, or by a drag, and whether it did. */
export type OrderMove = { by: OrderDirection | 'drag'; id: string; isDone: boolean }

/** Whether the item moved is no longer among `items`, so focus goes to the link that ends the ordering. */
export function isMovedItemGone(move: OrderMove | null, items: readonly { id: string }[]): boolean {
  return move !== null && !items.some(({ id }) => id === move.id)
}
