import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { popoverAnchor, popoverTriggerAnchor } from '../popover-anchor.ts'

export type PopoverProps = {
  /** `PopoverTrigger`, where the panel has a button of its own, and `PopoverPanel`. */
  children?: RemixNode
  /**
   * The panel's id, where something outside opens it by a key of its own: an item of an
   * `ActionMenu` names it. Without it the id is the component's own.
   */
  id?: string
}

export type PopoverContext = { panelId: string; titleId: string }

/* Costs the page no box: the trigger stands where the caller put the popover. The panel hangs under
   that trigger, and where there is none under what opens it from outside. */
const popoverStyle = css({
  '--vdm-popover-anchor': 'var(--vdm-popover-outside)',
  display: 'contents',
  '&:has([data-popover-trigger])': { '--vdm-popover-anchor': 'var(--vdm-popover-trigger)' },
})

/**
 * The design system's popover: edits one thing that already has its place on the screen and can be
 * taken back, while the page behind stays readable. A decision is a `Dialog`, a list of actions an
 * `ActionMenu`.
 *
 * The browser's own `popover`, so it opens, closes on Escape and on a press elsewhere (on iOS from
 * 18.3) and returns the focus with no script. Its actions always hold a
 * `PopoverClose`, for whoever does not know the other two ways out.
 */
export function Popover(handle: Handle<PopoverProps, PopoverContext>) {
  return () => {
    let panelId = handle.props.id ?? `popover-${handle.id}`
    handle.context.set({ panelId, titleId: `${panelId}-title` })
    return (
      <div
        data-popover=""
        mix={popoverStyle}
        style={{
          '--vdm-popover-outside': popoverAnchor(panelId),
          '--vdm-popover-trigger': popoverTriggerAnchor(panelId),
        }}
      >
        {handle.props.children}
      </div>
    )
  }
}
