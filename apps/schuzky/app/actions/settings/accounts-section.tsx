import { accountDomain } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { AccountState } from '@vednemesicnik/server-kit/app-account/account-store.server.ts'
import type { ConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection.ts'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { AccountCard } from '@vednemesicnik/ui/public/account-card/component.tsx'
import { AccountCardAction } from '@vednemesicnik/ui/public/account-card-action/component.tsx'
import { AccountCardHead } from '@vednemesicnik/ui/public/account-card-head/component.tsx'
import { AccountCardHint } from '@vednemesicnik/ui/public/account-card-hint/component.tsx'
import { AccountCardName } from '@vednemesicnik/ui/public/account-card-name/component.tsx'
import { AccountCardText } from '@vednemesicnik/ui/public/account-card-text/component.tsx'
import { AccountList } from '@vednemesicnik/ui/public/account-list/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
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

const TAGS = {
  connected: { label: 'Připojeno', tone: 'done' },
  disconnected: { label: 'Odpojeno', tone: 'problem' },
  'not-connected': { label: 'Nepřipojeno', tone: 'waiting' },
} as const

/**
 * The card of `schuzky.app@` in its three states (`16c`). A refused return from Google stands above
 * the button; while the account is connected, since somebody connected it meanwhile, under the
 * head, as the card has no button then.
 */
function AppAccountCard(handle: Handle<{ view: AccountView }>) {
  return () => {
    let { expectedEmail, refusal, status } = handle.props.view
    let tag = TAGS[status]
    let isConnected = status === 'connected'
    let message =
      refusal === null ? null : (
        <Callout tone={isConnected ? 'info' : 'error'}>
          <p style={{ margin: 0 }}>{refusalMessage(refusal, expectedEmail, isConnected)}</p>
        </Callout>
      )

    return (
      <AccountCard>
        <AccountCardHead>
          <AccountCardName email={expectedEmail} />
          <StatusTag tone={tag.tone}>{tag.label}</StatusTag>
        </AccountCardHead>
        {isConnected ? (
          <>
            {message}
            <AccountCardText>{CONNECTED_CARD_TEXT}</AccountCardText>
          </>
        ) : (
          <>
            <AccountCardText>
              {status === 'not-connected' ? NOT_CONNECTED_CARD_TEXT : DISCONNECTED_CARD_TEXT}
            </AccountCardText>
            {message}
            {/* A whole-page navigation, like the sign-in: the answer sends the browser to
                accounts.google.com, which the client runtime's fetch could not follow. */}
            <AccountCardAction>
              <form action={routes.settings.account.connect.href()} data-rmx-document method="post">
                <CsrfField />
                <Button size="sm" type="submit">
                  {status === 'not-connected' ? 'Připojit účet' : 'Připojit znovu'}
                </Button>
              </form>
            </AccountCardAction>
            <AccountCardHint>{connectHint(expectedEmail)}</AccountCardHint>
          </>
        )}
      </AccountCard>
    )
  }
}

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

/** _Žádosti Schůzek_ (`16a`), where the banner and the return from Google lead by `#accounts`. */
export function AccountsSection(handle: Handle<AccountsSectionProps>) {
  return () => {
    let { account, mix } = handle.props
    return (
      <DetailSection id="accounts" mix={mix} titleId="accounts-title">
        <DetailSectionTitle>Žádosti Schůzek</DetailSectionTitle>
        <AccountList>
          <AppAccountCard view={account} />
          <MailboxCard email={`schuzky@${accountDomain(account.expectedEmail)}`} />
        </AccountList>
      </DetailSection>
    )
  }
}
