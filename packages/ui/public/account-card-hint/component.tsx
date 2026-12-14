import type { Handle, Props } from 'remix/component'

import { accountCardTextStyle } from '../account-card-text-style.ts'

/** Everything a `<p>` takes but a class, since the look is the card's text's. */
export type AccountCardHintProps = Omit<Props<'p'>, 'class'>

/** What happens after the `AccountCardAction` above it. */
export function AccountCardHint(handle: Handle<AccountCardHintProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <p {...attributes} mix={[accountCardTextStyle, mix]} />
  }
}
