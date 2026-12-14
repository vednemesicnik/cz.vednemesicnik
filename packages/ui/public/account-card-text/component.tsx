import type { Handle, Props } from 'remix/component'

import { accountCardTextStyle } from '../account-card-text-style.ts'

/** Everything a `<p>` takes but a class, since the look is the card's text's. */
export type AccountCardTextProps = Omit<Props<'p'>, 'class'>

/** What the account is for, or what to do about its state. */
export function AccountCardText(handle: Handle<AccountCardTextProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} mix={[accountCardTextStyle, mix]} />
  }
}
