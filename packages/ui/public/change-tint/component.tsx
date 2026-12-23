import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { CHANGE_SLAB } from '../change-slab.ts'

export type ChangeTintProps = Omit<Props<'div'>, 'class'> & {
  /**
   * For a block with no inset of its own, such as a phone's row in a list without a frame: the tint
   * reaches 8 px past its sides, which the page's margin has to hold.
   */
  hasOverhang?: boolean
  /** Just changed: on the tint of a change until the next load. */
  isChanged?: boolean
}

/* The design system's `.vdm-changed` and its `--overhang`. A frame, a background or a padding is the
   caller's `mix`, which leaves `position` alone. */
const tintStyle = css({
  ...CHANGE_SLAB,
  '&[data-overhang]': { '--changed-inset': '4px -8px' },
})

/**
 * A block that can be marked as just changed: a link renewed, a group whose folder was fixed. Its
 * content stands in elements, over the tint. A row of a `Table` takes its `isChanged` instead.
 */
export function ChangeTint(handle: Handle<ChangeTintProps>) {
  return () => {
    let { hasOverhang = false, isChanged = false, mix, ...attributes } = handle.props
    return (
      <div
        {...attributes}
        data-changed={isChanged ? '' : undefined}
        data-overhang={hasOverhang ? '' : undefined}
        mix={[tintStyle, mix]}
      />
    )
  }
}
