import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the list's own. */
export type AccountListProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-accounts`: the cards beside each other while each has its 240 px. */
const listStyle = css({
  display: 'grid',
  gap: '16px',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
})

/** The accounts an app works with, an `AccountCard` each. */
export function AccountList(handle: Handle<AccountListProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} mix={[listStyle, mix]} />
  }
}
