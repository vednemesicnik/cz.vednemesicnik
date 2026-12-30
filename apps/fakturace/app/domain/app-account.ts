import type { AccountWords } from '@vednemesicnik/server-kit/app-account/account-card.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * The account the app calls Google's APIs as: the scopes it asks for and what the app says of it.
 * Whether a return from Google may become the account, and the words around connecting it, are the
 * server kit's.
 */

/**
 * Everything the app does as the account: it writes the accountant's sheet. The scope reaches the
 * sheets somebody shared with the account and nothing else on Drive.
 */
export const APP_ACCOUNT_SCOPES = ['https://www.googleapis.com/auth/spreadsheets'] as const

/** What the account's card asks to be allowed, and says of it in each of its states. */
export const ACCOUNT_WORDS: AccountWords = {
  permission: tied`pracovat s tabulkami Google`,
  texts: {
    connected: tied`Pod tímto účtem aplikace zapisuje do tabulky pro účetní vystavené doklady a jejich platby.`,
    disconnected: tied`Připojte účet znovu, aby aplikace mohla zapisovat do tabulky pro účetní vystavené doklady a jejich platby.`,
    'not-connected': tied`Připojte účet, aby aplikace mohla zapisovat do tabulky pro účetní vystavené doklady a jejich platby.`,
  },
}

/** What the card of the mailbox the e-mails leave from says. */
export const MAILBOX_CARD_TEXT = tied`Z této adresy odcházejí faktury a upomínky pod jménem spolku. Ve schránce se automaticky vyhledávají zprávy o nedoručení a faktura podle nich dostane štítek Nedoručeno. Aplikace se ke schránce nepřihlašuje.`

/** What the banner says does not work until the account is connected. */
export const WITHOUT_ACCOUNT = tied`Bez něj se tabulka pro účetní neaktualizuje.`
