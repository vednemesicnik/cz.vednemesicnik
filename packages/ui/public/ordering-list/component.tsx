import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { OrderDrag } from '../order-drag/component.tsx'
import { OrderList } from '../order-list/component.tsx'

export type OrderingListProps = {
  /** An `OrderRow` with `isOrdered` for each item, its `OrderForm` with `isDragged`. */
  children?: RemixNode
  /** The list's id, which its drag finds it by. */
  id: string
  /** What the list holds, for a screen reader. */
  label: string
  /** `movedText()` of the move that brought the page here, or `null` when none did. */
  moved: string | null
}

/* The line of a move being saved runs along the list's top edge. */
const boxStyle = css({ position: 'relative' })

/**
 * An `OrderList` in the mode where its order changes: each row is moved by its two buttons or
 * dragged by its grip, and each move is saved at once. The region under it says a move to a screen
 * reader, the same after a button and after a drag; it stands there before the first one, so
 * filling it in is heard.
 */
export function OrderingList(handle: Handle<OrderingListProps>) {
  return () => {
    let { children, id, label, moved } = handle.props
    return (
      <div mix={boxStyle}>
        <OrderDrag listId={id} />
        <OrderList id={id} label={label}>
          {children}
        </OrderList>
        <span class="vdm-sr-only" role="status">
          {moved}
        </span>
      </div>
    )
  }
}
