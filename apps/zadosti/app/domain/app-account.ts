import { shortAccount } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { AccountWords } from '@vednemesicnik/server-kit/app-account/account-card.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * The account the app files an admission as: the scope it asks for and what the app says of it on
 * `20f` and `20z` (`ba7ou5xl`). Whether a return from Google may become the account, and the words
 * around connecting it, are the server kit's.
 */

/**
 * All of Drive, the sheets in it included: nothing narrower can write into a folder the app did not
 * create. What holds the account back is that it is a member of one shared drive only.
 */
export const APP_ACCOUNT_SCOPES = ['https://www.googleapis.com/auth/drive'] as const

/** What the account's card asks to be allowed, and says of it in each of its states. */
export const ACCOUNT_WORDS: AccountWords = {
  permission: 'pracovat se soubory na Disku',
  texts: {
    connected: tied`Pod tímto účtem aplikace zapisuje nové členy do tabulky členů a ukládá jejich prohlášení na sdílený disk.`,
    disconnected: tied`Připojte účet znovu, aby aplikace mohla zapisovat nové členy do tabulky členů a ukládat jejich prohlášení na sdílený disk.`,
    'not-connected': tied`Připojte účet, aby aplikace mohla zapisovat nové členy do tabulky členů a ukládat jejich prohlášení na sdílený disk.`,
  },
}

/**
 * The mailbox the e-mails go from (`zadosti@`), which the app never connects (`po6oqpvd`). It says
 * nothing of replies, since they have no address in common.
 */
export const MAILBOX_CARD_TEXT = tied`Z této adresy odcházejí všechny e-maily aplikace Žádosti. Aplikace se ke schránce nepřihlašuje ani ji nečte.`

const WITHOUT_ACCOUNT = tied`Bez něj nejde zapsat přijetí do spolku.`

export function notConnectedBanner(expectedEmail: string): string {
  return `Připojte účet ${shortAccount(expectedEmail)}. ${WITHOUT_ACCOUNT}`
}

export function disconnectedBanner(expectedEmail: string): string {
  return `Znovu připojte účet ${shortAccount(expectedEmail)}. ${WITHOUT_ACCOUNT}`
}
