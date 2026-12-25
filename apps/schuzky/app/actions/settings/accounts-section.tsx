import { accountDomain } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { AccountState } from '@vednemesicnik/server-kit/app-account/account-store.server.ts'
import type { ConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection.ts'
import { AppAccountCard } from '@vednemesicnik/ui/app-account-card/component.tsx'
import { AccountCard } from '@vednemesicnik/ui/public/account-card/component.tsx'
import { AccountCardHead } from '@vednemesicnik/ui/public/account-card-head/component.tsx'
import { AccountCardName } from '@vednemesicnik/ui/public/account-card-name/component.tsx'
import { AccountCardText } from '@vednemesicnik/ui/public/account-card-text/component.tsx'
import { AccountList } from '@vednemesicnik/ui/public/account-list/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import type { Handle, Props } from 'remix/component'

import {
  CONNECTED_CARD_TEXT,
  connectHint,
  DISCONNECTED_CARD_TEXT,
  MAILBOX_CARD_TEXT,
  NOT_CONNECTED_CARD_TEXT,
  refusalMessage,
} from '../../domain/app-account.ts'
import { routes } from '../../routes.ts'

/** The account's card: how it stands, and why the last return from Google was refused. */
export type AccountView = {
  /** `schuzky.app@…`: the only account a connection accepts. */
  expectedEmail: string
  refusal: ConnectionRefusal | null
  status: AccountState['status']
}

/** What the card says of the account in its three states (`16c`). */
const CARD_TEXTS = {
  connected: CONNECTED_CARD_TEXT,
  disconnected: DISCONNECTED_CARD_TEXT,
  'not-connected': NOT_CONNECTED_CARD_TEXT,
} satisfies Record<AccountState['status'], string>

/** The mailbox `schuzky@`: the app never connects it, so it has no state and no button (`16a`). */
function MailboxCard(handle: Handle<{ email: string }>) {
  return () => (
    <AccountCard>
      <AccountCardHead>
        <AccountCardName email={handle.props.email} />
      </AccountCardHead>
      <AccountCardText>{MAILBOX_CARD_TEXT}</AccountCardText>
    </AccountCard>
  )
}

export type AccountsSectionProps = {
  account: AccountView
  /** Lays the section out among the page's others. */
  mix?: Props<'section'>['mix']
}

/** _Účty Schůzek_ (`16a`), where the banner and the return from Google lead by `#accounts`. */
export function AccountsSection(handle: Handle<AccountsSectionProps>) {
  return () => {
    let { account, mix } = handle.props
    let { expectedEmail, refusal, status } = account
    return (
      <DetailSection id="accounts" mix={mix} titleId="accounts-title">
        <DetailSectionTitle>Účty Schůzek</DetailSectionTitle>
        <AccountList>
          <AppAccountCard
            connectHref={routes.settings.account.connect.href()}
            expectedEmail={expectedEmail}
            hint={connectHint(expectedEmail)}
            refusal={
              refusal === null
                ? null
                : refusalMessage(refusal, expectedEmail, status === 'connected')
            }
            status={status}
            text={CARD_TEXTS[status]}
          />
          <MailboxCard email={`schuzky@${accountDomain(expectedEmail)}`} />
        </AccountList>
      </DetailSection>
    )
  }
}
