import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { shortAccount } from './account-address.ts'
import type { ConnectionRefusal } from './connection.ts'

/*
 * What an app says around connecting the account it works as (`fxmhsx1r`). Its `permission` is what
 * the person allows it in Google, after _povolte aplikaci_: _pracovat se soubory na Disku_.
 */

/** Under the button of an account that is not connected: which account to pick and what to allow. */
export function connectHint(expectedEmail: string, permission: string): string {
  return tied`V Googlu vyberte účet ${expectedEmail} a povolte aplikaci ${permission}.`
}

/** The toast once the account is connected. */
export function connectedToast(expectedEmail: string): string {
  return `Účet ${shortAccount(expectedEmail)} je připojený.`
}

/**
 * The banner over the screens of whoever connects the account, while the app cannot work as it.
 *
 * @param withoutAccount The app's sentence for what does not work until then: _Bez něj nejde …_
 */
export function accountBannerText(
  status: 'disconnected' | 'not-connected',
  expectedEmail: string,
  withoutAccount: string,
): string {
  let step = status === 'not-connected' ? 'Připojte účet' : 'Znovu připojte účet'
  return `${step} ${shortAccount(expectedEmail)}. ${withoutAccount}`
}

export type RefusedConnection = {
  expectedEmail: string
  /** Somebody else connected the account meanwhile. */
  isConnected: boolean
  permission: string
}

/**
 * The Callout after a refused return from Google. While the account is connected, every refusal gets
 * the one sentence that says it still is.
 */
export function refusalMessage(
  refusal: ConnectionRefusal,
  { expectedEmail, isConnected, permission }: RefusedConnection,
): string {
  if (isConnected) {
    return tied`Účet ${shortAccount(expectedEmail)} už je připojený. Váš pokus o připojení se nepodařil, ale účet zůstává připojený.`
  }

  switch (refusal.reason) {
    case 'wrong-account':
      return tied`Vyberte v Googlu účet ${expectedEmail}. Účet ${refusal.email} připojit nejde.`
    case 'missing-scope':
      return tied`Povolte v Googlu aplikaci ${permission}. Bez tohoto povolení účet připojit nejde.`
    case 'failed':
      return 'Zkuste účet připojit znovu.'
  }
}
