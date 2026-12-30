import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { Button } from '../button/component.tsx'

export type SelectionBarClearProps = Omit<Props<'button'>, 'children' | 'class' | 'type'>

/* The design system's `.vdm-selectionbar__end`. */
const endStyle = css({ marginLeft: 'auto' })

/**
 * _Zrušit výběr_ at the end of a `SelectionBar`: a reset of the form the row boxes belong to, so it
 * unticks them with no script. Outside that form it takes its id as `form`, as the boxes do.
 * The bar goes away with the focus in it, so an app with an island moves it back to the list.
 */
export function SelectionBarClear(handle: Handle<SelectionBarClearProps>) {
  return () => (
    <span mix={endStyle}>
      <Button {...handle.props} size="sm" type="reset" variant="ghost">
        Zrušit výběr
      </Button>
    </span>
  )
}
