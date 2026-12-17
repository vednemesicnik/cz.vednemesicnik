import type { Handle, Props } from 'remix/component'

import { Button } from '../button/component.tsx'
import { IconArrowDown } from '../icon-arrow-down/component.tsx'
import { IconArrowUp } from '../icon-arrow-up/component.tsx'

export type OrderButtonProps = Omit<
  Props<'button'>,
  'aria-label' | 'children' | 'class' | 'type'
> & {
  direction: 'down' | 'up'
  /** What the button says to a screen reader, _Výš: Publikace_, since it shows an arrow alone. */
  label: string
}

/**
 * _Výš_ or _Níž_ of an item in a list being ordered without script (Portál's `15c`): a submit
 * button with an arrow, square and outlined. Its form says what moves; `disabled` at the list's
 * end, where the item cannot go further. Its other attributes (`name`, `value`) reach the button.
 */
export function OrderButton(handle: Handle<OrderButtonProps>) {
  return () => {
    let { direction, label, ...attributes } = handle.props
    return (
      <Button
        {...attributes}
        aria-label={label}
        data-order-button=""
        size="sm"
        title={label}
        type="submit"
        variant="outline"
      >
        {direction === 'up' ? <IconArrowUp /> : <IconArrowDown />}
      </Button>
    )
  }
}
