import type { Handle } from 'remix/component'

import { Button, type ButtonProps } from '../button/component.tsx'
import { popoverTriggerAnchor } from '../popover-anchor.ts'
import { Popover } from '../popover/component.tsx'

export type PopoverTriggerProps = Omit<
  ButtonProps,
  'isLabelKept' | 'isPending' | 'pendingLabel' | 'popovertarget' | 'style' | 'type'
>

/** The button that opens the panel of its `Popover` and shuts it again, an outline unless told. */
export function PopoverTrigger(handle: Handle<PopoverTriggerProps>) {
  return () => {
    let { panelId } = handle.context.get(Popover)
    let { variant = 'outline', ...attributes } = handle.props
    return (
      <Button
        {...attributes}
        data-popover-trigger=""
        popovertarget={panelId}
        style={{ anchorName: popoverTriggerAnchor(panelId) }}
        variant={variant}
      />
    )
  }
}
