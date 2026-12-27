import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'
import { OrderButton } from '../public/order-button/component.tsx'
import { ORDER_PLACE_FIELD, type OrderDirection } from '../public/order-marks.ts'
import { moveDownLabel, moveToStartLabel, moveUpLabel } from '../public/order-words.ts'
import { OWN_WAIT_MARK } from '../public/own-wait.ts'

export type OrderFormProps = {
  /** The move's address, which says what moves. */
  action: string
  /**
   * After a press on a page the browser loaded anew: focus lands on the same button, described by
   * the item's place, since a live region says nothing after a load. The runtime, which keeps the
   * focus itself, leaves it alone.
   */
  arrival?: { direction: OrderDirection; place: string }
  /** Whether _Na začátek_ stands before the two, for a list too long to climb place by place. */
  hasMoveToStart?: boolean
  isFirst: boolean
  isLast: boolean
  /** The item's name, which the buttons say to a screen reader. */
  name: string
  /** The ids of the list in the order the page shows. */
  seen: readonly string[]
}

/* The form stands in its row as if it were its buttons. */
const formStyle = css({ display: 'contents' })

const PLACE_ID = 'order-place'

/**
 * _Výš_ and _Níž_ of one item of a list being ordered, and _Na začátek_ where the list has it: one
 * form that works without script and sends the order the person saw, for the server kit's
 * `moveOf()`. The list's `OrderDrag` sends the place of a drag with it and draws its wait. Updated in
 * place, the page keeps its scroll and the pressed button its focus, so the next press moves the same
 * item on; the row around it is keyed by the item, so the button moves with it, and a button at the
 * end stays focusable.
 */
export function OrderForm(handle: Handle<OrderFormProps>) {
  return () => {
    let { action, arrival, hasMoveToStart = false, isFirst, isLast, name, seen } = handle.props
    let arrivalAt = (direction: OrderDirection) =>
      arrival?.direction === direction ? { 'aria-describedby': PLACE_ID, autofocus: true } : {}
    return (
      <form
        action={action}
        data-rmx-reset-focus="false"
        data-rmx-reset-scroll="false"
        method="post"
        mix={formStyle}
      >
        <CsrfField />
        <input name="seen" type="hidden" value={seen.join(',')} />
        <input name={ORDER_PLACE_FIELD} type="hidden" value="" />
        {hasMoveToStart ? (
          <OrderButton
            {...arrivalAt('top')}
            {...OWN_WAIT_MARK}
            direction="top"
            isAtEnd={isFirst}
            label={moveToStartLabel(name)}
            name="direction"
            value="top"
          />
        ) : null}
        <OrderButton
          {...arrivalAt('up')}
          {...OWN_WAIT_MARK}
          direction="up"
          isAtEnd={isFirst}
          label={moveUpLabel(name)}
          name="direction"
          value="up"
        />
        <OrderButton
          {...arrivalAt('down')}
          {...OWN_WAIT_MARK}
          direction="down"
          isAtEnd={isLast}
          label={moveDownLabel(name)}
          name="direction"
          value="down"
        />
        {arrival === undefined ? null : (
          <span hidden id={PLACE_ID}>
            {arrival.place}
          </span>
        )}
      </form>
    )
  }
}
