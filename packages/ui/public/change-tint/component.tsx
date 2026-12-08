import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

export type ChangeTintProps = Omit<Props<'div'>, 'class'> & {
  /** Just changed: on the tint of a change until the next load. */
  isChanged?: boolean
}

/* The design system's `.vdm-changed`. A frame, a radius or a padding is the caller's `mix`. */
const tintStyle = css({ '&[data-changed]': { backgroundColor: 'var(--bg-accent)' } })

/**
 * A block that can be marked as just changed: a link renewed, a group whose folder was fixed. A
 * row of a `Table` takes its `isChanged` instead.
 */
export function ChangeTint(handle: Handle<ChangeTintProps>) {
  return () => {
    let { isChanged = false, mix, ...attributes } = handle.props
    return <div {...attributes} data-changed={isChanged ? '' : undefined} mix={[tintStyle, mix]} />
  }
}
