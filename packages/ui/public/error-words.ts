import { tied } from './typography.ts'

/** What the error page says (Portál's page 31), chosen by the status and by whether a form was sent. */
export type ErrorWords = { text?: string; title: string }

/** `31a`, an address with nothing behind it, whatever the reason. */
export const NOT_FOUND: ErrorWords = {
  text: tied`Zkontrolujte adresu, může být neúplná nebo stará.`,
  title: 'Stránka nenalezena',
}

/** `31b`: the page does not know why, nor who would let the person in. */
export const NOT_ALLOWED: ErrorWords = { title: 'Sem nemáte přístup' }

/** `31c`: a form the app refused, so nothing was written. */
export const FORM_REFUSED: ErrorWords = {
  text: tied`Vraťte se v prohlížeči o stránku zpět a případný rozepsaný text si zkopírujte. Pak stránku načtěte znovu a akci zopakujte.`,
  title: 'Akce se neprovedla',
}

/** `31d`: the app's own error while a page was being opened. */
export const NOT_LOADED: ErrorWords = {
  text: tied`Zkuste to za chvíli znovu. Chyba se nahlásila sama.`,
  title: tied`Stránku se nepodařilo načíst`,
}

/** `31e`: the app's own error after a form, so nobody knows whether the change was written. */
export const FORM_UNCERTAIN: ErrorWords = {
  text: tied`Vraťte se v prohlížeči o stránku zpět a případný rozepsaný text si zkopírujte. Pak stránku načtěte znovu a zkontrolujte, jestli se změna uložila. Pokud ne, akci zopakujte.`,
  title: 'Akce se možná neprovedla',
}

/** `31e`, a form that is safe to send again, but only from the page it was sent from. */
export const FORM_UNCERTAIN_RESENDABLE: ErrorWords = {
  text: tied`Vraťte se v prohlížeči o stránku zpět a odešlete formulář znovu. Stránku neobnovujte.`,
  title: 'Akce se možná neprovedla',
}
