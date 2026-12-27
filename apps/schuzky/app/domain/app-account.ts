import { shortAccount } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { AccountWords } from '@vednemesicnik/server-kit/app-account/account-card.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * The account the app calls Google's APIs as: the scopes it asks for and what the app says of it on
 * `16a` and `16c` (`kxeqmj6f`). Whether a return from Google may become the account, and the words
 * around connecting it, are the server kit's.
 */

/**
 * Everything the app does as the account, asked for at once so it is connected once. Each is the
 * narrowest that Google's reference accepts for what it is asked for.
 */
export const APP_ACCOUNT_SCOPES = [
  /* Free/busy of the members. Google describes `calendar.freebusy` as the
     availability in one's own calendars. */
  'https://www.googleapis.com/auth/calendar.events.freebusy',
  /* The events in the association's calendar. `calendar.events.owned` would not do: the calendar
     is shared with the account, not owned by it. */
  'https://www.googleapis.com/auth/calendar.events',
  /* The calendars Settings picks the association's from. */
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  /* The people of the domain. */
  'https://www.googleapis.com/auth/directory.readonly',
  /* The groups that can be invited and their members. */
  'https://www.googleapis.com/auth/cloud-identity.groups.readonly',
] as const

/** What the account's card asks to be allowed, and says of it in each of its states. */
export const ACCOUNT_WORDS: AccountWords = {
  permission: tied`pracovat s kalendáři a adresářem`,
  texts: {
    connected: tied`Pod tímto účtem aplikace čte volno a obsazeno v kalendářích domény, hledá lidi a skupiny k pozvání a zapisuje události do kalendáře spolku.`,
    disconnected: tied`Připojte účet znovu, aby aplikace mohla ukazovat obsazenost z kalendářů, nabízet lidi a skupiny k pozvání a zapisovat události do kalendáře spolku.`,
    'not-connected': tied`Připojte účet, aby aplikace mohla ukazovat obsazenost z kalendářů, nabízet lidi a skupiny k pozvání a zapisovat události do kalendáře spolku.`,
  },
}

export const MAILBOX_CARD_TEXT = tied`Z této adresy odcházejí e-maily Schůzek. Odpovědi chodí organizátorovi schůzky. Aplikace se ke schránce nepřihlašuje ani ji nečte.`

const WITHOUT_ACCOUNT = tied`Bez něj se u termínů neukáže obsazenost, při pozvání se nenabídnou lidé ani skupiny z adresáře a schůzku nelze zapsat do kalendáře spolku.`

export function notConnectedBanner(expectedEmail: string): string {
  return `Připojte účet ${shortAccount(expectedEmail)}. ${WITHOUT_ACCOUNT}`
}

export function disconnectedBanner(expectedEmail: string): string {
  return `Znovu připojte účet ${shortAccount(expectedEmail)}. ${WITHOUT_ACCOUNT}`
}
