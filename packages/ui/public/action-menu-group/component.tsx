import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type ActionMenuGroupProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-actionmenu__group`. */
const groupStyle = css({ display: 'inline-flex', gap: '8px', position: 'relative' })

/**
 * The end of a page's row of actions: the last button and an `ActionMenu` that `opensFrom` the
 * `group`. The two wrap as one, and the menu starts at the group's left edge, so it stays on a
 * phone's screen whichever row they end up in, before the runtime places it too; in the wide row
 * of a `DetailHeader` it ends at the right one. Its attributes reach the `<span>`.
 */
export function ActionMenuGroup(handle: Handle<ActionMenuGroupProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} data-action-menu-group="" mix={[groupStyle, mix]} />
  }
}
