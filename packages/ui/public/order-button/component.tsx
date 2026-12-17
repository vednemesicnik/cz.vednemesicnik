import type { Handle, Props } from 'remix/component'

import { Button } from '../button/component.tsx'
import { IconArrowDown } from '../icon-arrow-down/component.tsx'
import { IconArrowUp } from '../icon-arrow-up/component.tsx'

export type OrderButtonProps = Omit<
  Props<'button'>,
  'aria-label' | 'children' | 'class' | 'type'
> & {
  direction: 'down' | 'up'
  /**
   * Whether the item stands at the end the button leads to. The button then looks disabled but
   * keeps its focus, since a press that just moved the item there leaves focus on it; a press of
   * it moves nothing, which the server answers.
   */
  isAtEnd?: boolean
  /** What the button says to a screen reader, _Výš: Publikace_, since it shows an arrow alone. */
  label: string
}

/**
 * _Výš_ or _Níž_ of an item in a list being ordered without script (Portál's `15c`): a submit
 * button with an arrow, square and outlined. Its form says what moves; `isAtEnd` at the list's
 * end, where the item cannot go further. Its other attributes (`name`, `value`) reach the button.
 */
export function OrderButton(handle: Handle<OrderButtonProps>) {
  return () => {
    let { direction, isAtEnd = false, label, ...attributes } = handle.props
    return (
      <Button
        {...attributes}
        aria-disabled={isAtEnd ? 'true' : undefined}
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
