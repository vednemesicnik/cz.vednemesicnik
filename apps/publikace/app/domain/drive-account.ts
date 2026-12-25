/**
 * The account the app acts as on Drive: the scope it needs and the words `14g`, `14h` and `14c`
 * give it. The wording went through the copywriter (`fxmhsx1r`). Whether a return from Google may
 * become the account is the server kit's `decideConnection()`.
 */

import { shortAccount } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { ConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** The scope the app asks for. Anything narrower cannot create in a folder it did not create. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive'

export const NOT_CONNECTED_CARD_TEXT = tied`Připojte účet, aby aplikace mohla zakládat vydání a pracovat se soubory na Disku.`

/*
 * The two cards that name the record follow whether the deployment has a Registr, as Soubory na
 * Disku above them does, so one page never says both (`14j`, `14c`).
 */

export function connectedCardText(hasRegistry: boolean): string {
  return hasRegistry
    ? tied`Pod tímto účtem běží úlohy na pozadí. Aplikace pod ním zakládá složky a dokumenty na sdíleném disku a zapisuje do Registru a Evidence. Soubory patří disku.`
    : tied`Pod tímto účtem běží úlohy na pozadí. Aplikace pod ním zakládá složky a dokumenty na sdíleném disku a zapisuje do Evidence. Soubory patří disku.`
}

export function disconnectedCardText(hasRegistry: boolean): string {
  return hasRegistry
    ? tied`Připojte účet znovu, aby aplikace mohla pracovat se soubory na Disku. Po připojení účtu aplikace do Registru a Evidence doplní všechny čekající změny.`
    : tied`Připojte účet znovu, aby aplikace mohla pracovat se soubory na Disku. Po připojení účtu aplikace do Evidence doplní všechny čekající změny.`
}

export const MAILBOX_CARD_TEXT = tied`Z této adresy odcházejí všechny e-maily Publikace. Chodí sem i odpovědi na žádosti o souhlas. Aplikace se ke schránce nepřihlašuje ani ji nečte. Pokud odpověď nezní přesně „Souhlasím“, dostane aplikace při kontrole i její znění.`

/** Under the button in _Nepřipojeno_ and _Odpojeno_. */
export function connectHint(expectedEmail: string): string {
  return tied`V Googlu vyberte účet ${expectedEmail} a povolte aplikaci pracovat se soubory na Disku.`
}

export function notConnectedBanner(expectedEmail: string): string {
  return `Připojte účet ${shortAccount(expectedEmail)}. Bez připojení nejde zakládat vydání ani pracovat se soubory na Disku.`
}

export function disconnectedBanner(expectedEmail: string): string {
  return `Znovu připojte účet ${shortAccount(expectedEmail)}. Bez připojení nejde zakládat vydání ani pracovat se soubory na Disku.`
}

export function connectedToast(expectedEmail: string): string {
  return `Účet ${shortAccount(expectedEmail)} je připojený.`
}

/**
 * The Callout after a refused return (`14h`). While the account is connected — somebody else
 * connected it meanwhile — every refusal gets the one sentence that says it still is.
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
