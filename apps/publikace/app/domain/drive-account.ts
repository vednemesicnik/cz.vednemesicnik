/**
 * The account the app acts as on Drive: the scope it needs and what the app says of it on `14g` and
 * `14c`, worded by the copywriter (`fxmhsx1r`). Whether a return from Google may become the
 * account, and the words around connecting it, are the server kit's.
 */

import { shortAccount } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { AccountWords } from '@vednemesicnik/server-kit/app-account/account-card.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** The scope the app asks for. Anything narrower cannot create in a folder it did not create. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive'

/**
 * What the account's card asks to be allowed, and says of it in each of its states.
 *
 * @param hasRegistry Whether the deployment has a Registr. The texts that name the record follow
 *   it, as Soubory na Disku above them does, so one page never says both (`14j`, `14c`).
 */
export function accountWords(hasRegistry: boolean): AccountWords {
  return {
    permission: 'pracovat se soubory na Disku',
    texts: {
      connected: hasRegistry
        ? tied`Pod tímto účtem běží úlohy na pozadí. Aplikace pod ním zakládá složky a dokumenty na sdíleném disku a zapisuje do Registru a Evidence. Soubory patří disku.`
        : tied`Pod tímto účtem běží úlohy na pozadí. Aplikace pod ním zakládá složky a dokumenty na sdíleném disku a zapisuje do Evidence. Soubory patří disku.`,
      disconnected: hasRegistry
        ? tied`Připojte účet znovu, aby aplikace mohla pracovat se soubory na Disku. Po připojení účtu aplikace do Registru a Evidence doplní všechny čekající změny.`
        : tied`Připojte účet znovu, aby aplikace mohla pracovat se soubory na Disku. Po připojení účtu aplikace do Evidence doplní všechny čekající změny.`,
      'not-connected': tied`Připojte účet, aby aplikace mohla zakládat vydání a pracovat se soubory na Disku.`,
    },
  }
}

export const MAILBOX_CARD_TEXT = tied`Z této adresy odcházejí všechny e-maily Publikace. Chodí sem i odpovědi na žádosti o souhlas. Aplikace se ke schránce nepřihlašuje ani ji nečte.`

export function notConnectedBanner(expectedEmail: string): string {
  return `Připojte účet ${shortAccount(expectedEmail)}. Bez připojení nejde zakládat vydání ani pracovat se soubory na Disku.`
}

export function disconnectedBanner(expectedEmail: string): string {
  return `Znovu připojte účet ${shortAccount(expectedEmail)}. Bez připojení nejde zakládat vydání ani pracovat se soubory na Disku.`
}
