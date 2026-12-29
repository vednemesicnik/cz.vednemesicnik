import { tied } from './typography.ts'

/** What the error page says (Portál's page 31), chosen by the status and by whether a form was sent. */
export type ErrorWords = { text?: string; title: string }

/** `31a`, an address with nothing behind it, whatever the reason. */
export const NOT_FOUND: ErrorWords = {
  text: tied`Zkontrolujte adresu.`,
  title: 'Stránka nenalezena',
}

/** `31b`: the page does not know why, nor who would let the person in. */
export const NOT_ALLOWED: ErrorWords = { title: 'Sem nemáte přístup' }

/** `31c`: a form the app refused, so nothing was written. */
export const FORM_REFUSED: ErrorWords = {
  text: tied`V prohlížeči se vraťte o krok zpět. Případný rozepsaný text si zkopírujte. Pak stránku obnovte a akci zopakujte.`,
  title: 'Akce se neprovedla',
}

/**
 * A form that a rule of the app refused, under the rule's own sentence. It never says to reload the
 * form: what was filled in would be lost and the rule would still hold. A form is still filled in
 * after a step back only when it was sent as a whole page (`data-rmx-document`).
 */
export const RULE_REFUSED: ErrorWords = {
  text: tied`V prohlížeči se vraťte o krok zpět. Pokud jste něco vyplnili, najdete to tam.`,
  title: 'Akce se neprovedla',
}

/** `31d`: the app's own error while a page was being opened. */
export const NOT_LOADED: ErrorWords = {
  text: tied`Zkuste to za chvíli znovu.`,
  title: tied`Stránku se nepodařilo načíst`,
}

/**
 * `31e`: the app's own error after a form, so nobody knows whether the change was written. It never
 * says to repeat it: an e-mail may have gone although the page shows no change.
 */
export const FORM_UNCERTAIN: ErrorWords = {
  text: tied`V prohlížeči se vraťte o krok zpět. Případný rozepsaný text si zkopírujte. Pak stránku obnovte a zkontrolujte, jestli se změna projevila.`,
  title: tied`Výsledek akce není jistý`,
}

/** `31e`, a form that is safe to send again, but only from the page it was sent from. */
export const FORM_UNCERTAIN_RESENDABLE: ErrorWords = {
  text: tied`V prohlížeči se vraťte o krok zpět. Stránku neobnovujte. Odešlete formulář znovu.`,
  title: tied`Odeslání není potvrzené`,
}
