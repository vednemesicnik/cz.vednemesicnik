import type { Handle } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'
import { AccountCardAction } from '../public/account-card-action/component.tsx'
import { AccountCardHead } from '../public/account-card-head/component.tsx'
import { AccountCardHint } from '../public/account-card-hint/component.tsx'
import { AccountCardName } from '../public/account-card-name/component.tsx'
import { AccountCardText } from '../public/account-card-text/component.tsx'
import { AccountCard } from '../public/account-card/component.tsx'
import { Button } from '../public/button/component.tsx'
import { Callout } from '../public/callout/component.tsx'
import { StatusTag, type StatusTone } from '../public/status-tag/component.tsx'

/** How the account an app works as stands. */
export type AppAccountStatus = 'connected' | 'disconnected' | 'not-connected'

export type AppAccountCardProps = {
  /** Where _Připojit účet_ posts. */
  connectHref: string
  /** `publikace.app@…`: the only account a connection accepts. */
  expectedEmail: string
  /** Under the button: which account to pick and what to allow. */
  hint: string
  /** Why the last return from Google was refused, or `null`. */
  refusal: string | null
  status: AppAccountStatus
  /** What the app does as the account, or what it cannot do without it. */
  text: string
}

const TAGS = {
  connected: { label: 'Připojeno', tone: 'done' },
  disconnected: { label: 'Odpojeno', tone: 'problem' },
  'not-connected': { label: 'Nepřipojeno', tone: 'waiting' },
} satisfies Record<AppAccountStatus, { label: string; tone: StatusTone }>

/**
 * The card of the Google account an app works as, in its three states. A refused return from
 * Google stands above the button; while the account is connected, since somebody connected it
 * meanwhile, under the head, as the card has no button then.
 */
export function AppAccountCard(handle: Handle<AppAccountCardProps>) {
  return () => {
    let { connectHref, expectedEmail, hint, refusal, status, text } = handle.props
    let tag = TAGS[status]
    let isConnected = status === 'connected'
    let message =
      refusal === null ? null : (
        <Callout tone={isConnected ? 'info' : 'error'}>
          <p style={{ margin: 0 }}>{refusal}</p>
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
            <AccountCardText>{text}</AccountCardText>
          </>
        ) : (
          <>
            <AccountCardText>{text}</AccountCardText>
            {message}
            {/* A whole-page navigation, like the sign-in: the answer sends the browser to
                accounts.google.com, which the client runtime's fetch could not follow. */}
            <AccountCardAction>
              <form action={connectHref} data-rmx-document method="post">
                <CsrfField />
                <Button size="sm" type="submit">
                  {status === 'not-connected' ? 'Připojit účet' : 'Připojit znovu'}
                </Button>
              </form>
            </AccountCardAction>
            <AccountCardHint>{hint}</AccountCardHint>
          </>
        )}
      </AccountCard>
    )
  }
}
