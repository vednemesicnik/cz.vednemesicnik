import type { Handle } from 'remix/component'

import { AccountCardHead } from '../account-card-head/component.tsx'
import { AccountCardName } from '../account-card-name/component.tsx'
import { AccountCardText } from '../account-card-text/component.tsx'
import { AccountCard } from '../account-card/component.tsx'

export type MailboxCardProps = {
  /** `publikace@…`: the mailbox the app's e-mails go from. */
  email: string
  /** What goes from the mailbox, who reads it, and that the app does not sign in to it. */
  text: string
}

/**
 * The card of the mailbox an app sends from, beside the card of the account it works as
 * (`AppAccountCard`). The app never connects it, so it has no state and no button.
 */
export function MailboxCard(handle: Handle<MailboxCardProps>) {
  return () => (
    <AccountCard>
      <AccountCardHead>
        <AccountCardName email={handle.props.email} />
      </AccountCardHead>
      <AccountCardText>{handle.props.text}</AccountCardText>
    </AccountCard>
  )
}
