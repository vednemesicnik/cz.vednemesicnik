import { shortAccount } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { ConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * The account the app calls Google's APIs as: the scopes it asks for and the words `16a` and `16c`
 * give it (`kxeqmj6f`, the refusals `fxmhsx1r`). Whether a return from Google may become the
 * account is the server kit's `decideConnection()`.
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

export const NOT_CONNECTED_CARD_TEXT = tied`Připojte účet, aby aplikace mohla ukazovat obsazenost z kalendářů, nabízet lidi a skupiny k pozvání a zapisovat události do kalendáře spolku.`

export const DISCONNECTED_CARD_TEXT = tied`Připojte účet znovu, aby aplikace mohla ukazovat obsazenost z kalendářů, nabízet lidi a skupiny k pozvání a zapisovat události do kalendáře spolku.`

export const CONNECTED_CARD_TEXT = tied`Pod tímto účtem aplikace čte volno a obsazeno v kalendářích domény, hledá lidi a skupiny k pozvání a zapisuje události do kalendáře spolku.`

export const MAILBOX_CARD_TEXT = tied`Z této adresy odcházejí e-maily Schůzek. Odpovědi chodí organizátorovi schůzky. Aplikace se ke schránce nepřihlašuje ani ji nečte.`

/** Under the button in _Nepřipojeno_ and _Odpojeno_. */
export function connectHint(expectedEmail: string): string {
  return tied`V Googlu vyberte účet ${expectedEmail} a povolte aplikaci pracovat s kalendáři a adresářem.`
}

const WITHOUT_ACCOUNT = tied`Bez něj se u termínů neukáže obsazenost, při pozvání se nenabídnou lidé ani skupiny z adresáře a schůzku nelze zapsat do kalendáře spolku.`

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
      return tied`Povolte v Googlu aplikaci pracovat s kalendáři a adresářem. Bez tohoto povolení účet připojit nejde.`
    case 'failed':
      return 'Zkuste účet připojit znovu.'
  }
}
