import type { Handle, Props } from 'remix/component'

import { Button } from '../button/component.tsx'
import { IconArrowDown } from '../icon-arrow-down/component.tsx'
import { IconArrowUp } from '../icon-arrow-up/component.tsx'
import { IconArrowUpToLine } from '../icon-arrow-up-to-line/component.tsx'
import type { OrderDirection } from '../order-marks.ts'

export type OrderButtonProps = Omit<
  Props<'button'>,
  'aria-label' | 'children' | 'class' | 'type'
> & {
  direction: OrderDirection
  /**
   * Whether the item stands at the end the button leads to. The button then looks disabled but
   * keeps its focus, since a press that just moved the item there leaves focus on it; a press of
   * it moves nothing, which the server answers.
   */
  isAtEnd?: boolean
  /** What the button says to a screen reader, _Výš: Publikace_, since it shows an arrow alone. */
  label: string
}

const ICONS = { down: IconArrowDown, top: IconArrowUpToLine, up: IconArrowUp }

/**
 * _Na začátek_, _Výš_ or _Níž_ of an item in a list being ordered, which works without script: a
 * submit button with an arrow, square and outlined. Its form says what moves; `isAtEnd` at the
 * list's end, where the item cannot go further. Its other attributes (`name`, `value`) reach the
 * button.
 */
export function OrderButton(handle: Handle<OrderButtonProps>) {
  return () => {
    let { direction, isAtEnd = false, label, ...attributes } = handle.props
    let Icon = ICONS[direction]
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
        <Icon />
      </Button>
    )
  }
}
