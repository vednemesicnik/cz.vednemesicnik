import type { Handle, Props } from 'remix/component'

import { Button } from '../button/component.tsx'
import { IconX } from '../icon-x/component.tsx'

export type RepeatedRowRemoveProps = Omit<Props<'button'>, 'aria-label' | 'children' | 'class'> & {
  /** What the cross does, with the row in it, for a screen reader: _Odebrat 2. termín_. */
  label: string
}

/**
 * The cross at the end of a `RepeatedRow` that takes it out of the form (`.vdm-repeat__remove`,
 * whose size and place stand in `button-style.ts`). Its attributes reach the `<button>`, a `mix`
 * included.
 */
export function RepeatedRowRemove(handle: Handle<RepeatedRowRemoveProps>) {
  return () => {
    let { label, ...attributes } = handle.props
    return (
      <Button
        {...attributes}
        aria-label={label}
        data-repeated-row-remove=""
        size="sm"
        variant="ghost"
      >
        <IconX />
      </Button>
    )
  }
}
