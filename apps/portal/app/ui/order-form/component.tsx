import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { OrderButton } from '@vednemesicnik/ui/public/order-button/component.tsx'

import { moveDownLabel, moveUpLabel } from '../order-words.ts'

export type OrderFormProps = {
  /** The move's address, which says what moves. */
  action: string
  isFirst: boolean
  isLast: boolean
  /** The item's name, which the buttons say to a screen reader. */
  name: string
  /** The ids of the list in the order the page shows, comma-separated. */
  seen: string
}

/* The form stands in its row as if it were the two buttons. */
const formStyle = css({ display: 'contents' })

/**
 * _Výš_ and _Níž_ of one item in an order mode (`15c`, `20a`), one form without script that sends
 * the order the person saw. Updated in place, the page keeps its scroll and the pressed button its
 * focus, so the next press moves the same item on; the row around it is keyed by the item, so the
 * button moves with it, and a button at the end stays focusable.
 */
export function OrderForm(handle: Handle<OrderFormProps>) {
  return () => {
    let { action, isFirst, isLast, name, seen } = handle.props
    return (
      <form
        action={action}
        data-rmx-reset-focus="false"
        data-rmx-reset-scroll="false"
        method="post"
        mix={formStyle}
      >
        <CsrfField />
        <input name="seen" type="hidden" value={seen} />
        <OrderButton
          direction="up"
          isAtEnd={isFirst}
          label={moveUpLabel(name)}
          name="direction"
          value="up"
        />
        <OrderButton
          direction="down"
          isAtEnd={isLast}
          label={moveDownLabel(name)}
          name="direction"
          value="down"
        />
      </form>
    )
  }
}
