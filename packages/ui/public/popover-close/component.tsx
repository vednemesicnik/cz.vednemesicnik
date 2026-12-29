import type { Handle } from 'remix/component'

import { Button, type ButtonProps } from '../button/component.tsx'
import { Popover } from '../popover/component.tsx'

export type PopoverCloseProps = Omit<
  ButtonProps,
  'isLabelKept' | 'isPending' | 'pendingLabel' | 'popovertarget' | 'popovertargetaction' | 'type'
>

/** The button of `PopoverActions` that shuts the panel, _Hotovo_ or _Zrušit_, with no script. */
export function PopoverClose(handle: Handle<PopoverCloseProps>) {
  return () => {
    let { panelId } = handle.context.get(Popover)
    let { size = 'sm', variant = 'outline', ...attributes } = handle.props
    return (
      <Button
        {...attributes}
        popovertarget={panelId}
        popovertargetaction="hide"
        size={size}
        variant={variant}
      />
    )
  }
}
