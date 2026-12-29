import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type PopoverActionsProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-popover__actions`. */
const actionsStyle = css({ display: 'flex', gap: '8px', justifyContent: 'flex-end' })

/**
 * The buttons at the end of a `PopoverPanel`. A lone `PopoverClose`, _Hotovo_, where the panel never throws away what
 * was written.
 */
export function PopoverActions(handle: Handle<PopoverActionsProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} mix={[actionsStyle, mix]} />
  }
}
