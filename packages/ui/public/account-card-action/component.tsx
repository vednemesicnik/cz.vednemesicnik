import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is its own. */
export type AccountCardActionProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-account__act`: the button keeps the width of its words. */
const actionStyle = css({ display: 'flex' })

/** What can be done with the account: one button, in its form. */
export function AccountCardAction(handle: Handle<AccountCardActionProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} mix={[actionStyle, mix]} />
  }
}
