import type { Handle } from 'remix/component'
import { AccountCard } from '@vednemesicnik/ui/public/account-card/component.tsx'
import { AccountCardHead } from '@vednemesicnik/ui/public/account-card-head/component.tsx'
import { AccountCardName } from '@vednemesicnik/ui/public/account-card-name/component.tsx'
import { AccountCardText } from '@vednemesicnik/ui/public/account-card-text/component.tsx'

import { MAILBOX_CARD_TEXT } from '../../../domain/app-account.ts'

/**
 * The mailbox `zadosti@` beside the app's account, so that it is plain which does what. The app
 * never connects it, so it has no state and no button.
 */
export function MailboxCard(handle: Handle<{ email: string }>) {
  return () => (
    <AccountCard>
      <AccountCardHead>
        <AccountCardName email={handle.props.email} />
      </AccountCardHead>
      <AccountCardText>{MAILBOX_CARD_TEXT}</AccountCardText>
    </AccountCard>
  )
}
