import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<span>` takes but a class, since the look is its own. */
export type AccessWhoProps = Omit<Props<'span'>, 'class'>

/* The design system's `.vdm-access__who`: the avatar or the group's icon beside the text. */
const whoStyle = css({
  alignItems: 'center',
  display: 'flex',
  flex: '1 1 auto',
  gap: '10px',
  minWidth: 0,
})

/**
 * Who an `AccessRow` is about: an `Avatar` of 32 px for an account or an `AccessGroupIcon` for a
 * group, beside an `AccessText`.
 */
export function AccessWho(handle: Handle<AccessWhoProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <span {...attributes} data-access-who="" mix={[whoStyle, mix]} />
  }
}
