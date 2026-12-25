import { shortAccount } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { AccountState } from '@vednemesicnik/server-kit/app-account/account-store.server.ts'
import type { ConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * The account the app files an admission as: the permission it asks for and the words `20f` and
 * `20z` give it. Whether a return from Google may become the account is the server kit's
 * `decideConnection()`.
 */

/**
 * All of Drive, the sheets in it included: nothing narrower can write into a folder the app did not
 * create. What holds the account back is that it is a member of one shared drive only.
 */
export const APP_ACCOUNT_SCOPES = ['https://www.googleapis.com/auth/drive'] as const

/** What the card says of the account in each of its states. */
export const ACCOUNT_CARD_TEXTS = {
  connected: tied`Pod tímto účtem aplikace ukládá prohlášení přijatých na sdílený disk a zapisuje je do tabulky členů.`,
  disconnected: tied`Připojte účet znovu, aby aplikace mohla ukládat prohlášení přijatých na sdílený disk a zapisovat je do tabulky členů.`,
  'not-connected': tied`Připojte účet, aby aplikace mohla ukládat prohlášení přijatých na sdílený disk a zapisovat je do tabulky členů.`,
} satisfies Record<AccountState['status'], string>

/** Under the button in _Nepřipojeno_ and _Odpojeno_. */
export function connectHint(expectedEmail: string): string {
  return tied`V Googlu vyberte účet ${expectedEmail} a povolte aplikaci pracovat se soubory na Disku.`
}

const WITHOUT_ACCOUNT = tied`Bez něj nejde zapsat přijetí do spolku.`

export function notConnectedBanner(expectedEmail: string): string {
  return `Připojte účet ${shortAccount(expectedEmail)}. ${WITHOUT_ACCOUNT}`
}

export function disconnectedBanner(expectedEmail: string): string {
  return `Znovu připojte účet ${shortAccount(expectedEmail)}. ${WITHOUT_ACCOUNT}`
}

export function connectedToast(expectedEmail: string): string {
  return `Účet ${shortAccount(expectedEmail)} je připojený.`
}

/**
 * The Callout after a refused return. While the account is connected, since somebody else
 * connected it meanwhile, every refusal gets the one sentence that says it still is.
 */
export function refusalMessage(
  refusal: ConnectionRefusal,
  expectedEmail: string,
  isConnected: boolean,
): string {
  if (isConnected) {
    return tied`Účet ${shortAccount(expectedEmail)} už je připojený. Váš pokus o připojení se nepodařil, ale účet zůstává připojený.`
  }

  switch (refusal.reason) {
    case 'wrong-account':
      return tied`Vyberte v Googlu účet ${expectedEmail}. Účet ${refusal.email} připojit nejde.`
    case 'missing-scope':
      return tied`Povolte v Googlu aplikaci pracovat se soubory na Disku. Bez tohoto povolení účet připojit nejde.`
    case 'failed':
      return 'Zkuste účet připojit znovu.'
  }
}
