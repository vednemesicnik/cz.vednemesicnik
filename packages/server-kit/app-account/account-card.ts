import type { AppAccountCardProps } from '@vednemesicnik/ui/app-account-card/component.tsx'

import type { AccountState } from './account-store.server.ts'
import type { ConnectionRefusal } from './connection.ts'
import { connectHint, refusalMessage } from './connection-words.ts'

/** The account as Settings shows it: how it stands, and why the last return from Google was refused. */
export type AccountView = {
  /** `publikace.app@…`: the only account a connection accepts. */
  expectedEmail: string
  refusal: ConnectionRefusal | null
  status: AccountState['status']
}

/** What only the app can say of its account. */
export type AccountWords = {
  /** What the person allows the app in Google, after _povolte aplikaci_. */
  permission: string
  /** What the app does as the account, or cannot do without it, in each of its states. */
  texts: Record<AccountState['status'], string>
}

/** What `AppAccountCard` draws of the account; where _Připojit účet_ posts is the app's. */
export function accountCard(
  { expectedEmail, refusal, status }: AccountView,
  { permission, texts }: AccountWords,
): Omit<AppAccountCardProps, 'connectHref'> {
  let isConnected = status === 'connected'
  return {
    expectedEmail,
    hint: connectHint(expectedEmail, permission),
    refusal:
      refusal === null ? null : refusalMessage(refusal, { expectedEmail, isConnected, permission }),
    status,
    text: texts[status],
  }
}
