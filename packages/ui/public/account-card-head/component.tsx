import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the head's own. */
export type AccountCardHeadProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-account__head`. */
const headStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  gap: '12px',
  justifyContent: 'space-between',
})

/**
 * Whose card it is: an `AccountCardName`, and a `StatusTag` at the far end when the account has
 * a state.
 */
export function AccountCardHead(handle: Handle<AccountCardHeadProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} mix={[headStyle, mix]} />
  }
}
