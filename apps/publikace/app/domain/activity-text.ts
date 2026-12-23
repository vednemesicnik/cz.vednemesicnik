/** The words of the page that takes the answer to the yearly question (`22a`–`22f`). */

import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ActivityAnswer } from './activity-answer.ts'
import { formatPlainDate } from './time.ts'

/** A sentence that ends with an address: what comes before it, then the address and a full stop. */
export type WithMailbox = { before: string; mailbox: 'newsroom' | 'personal-data' }

/** Whose answer it is, above the heading: two people may read one mailbox. */
export function answerFor(name: string): string {
  return `Odpověď za: ${name}`
}

export const WAITING_TITLE: Record<ActivityAnswer, string> = {
  leave: 'Potvrďte odchod',
  return: tied`Jste pořád v redakci?`,
  stay: tied`Jste pořád v redakci?`,
}

export const CONFIRM_LABEL: Record<ActivityAnswer, string> = {
  leave: tied`Odejít z redakce`,
  return: tied`Jsem pořád v redakci`,
  stay: tied`Jsem pořád v redakci`,
}
export const CONFIRM_PENDING_LABEL = 'Ukládá se…'

/** What the button does, before it is pressed. Only somebody with a role is on the web. */
export function waitingLead(
  answer: ActivityAnswer,
  { hasRoles, leftOn }: { hasRoles: boolean; leftOn: Temporal.PlainDate | null },
): string {
  switch (answer) {
    case 'leave':
      return hasRoles
        ? tied`Odejít můžete i na čas. Jméno ze stránky Redakce na webu zmizí do hodiny.`
        : tied`Odejít můžete i na čas.`
    case 'return': {
      let since = leftOn === null ? 'Teď' : `Od ${formatPlainDate(leftOn)}`
      let back = tied`${since} vás máme mimo redakci, protože jsme nedostali odpověď. Po potvrzení vás do ní vrátíme.`
      return hasRoles ? tied`${back} Jméno se na stránce Redakce na webu zobrazí do hodiny.` : back
    }
    case 'stay':
      return tied`Potvrďte prosím, že jste pořád v redakci Vedneměsíčníku.`
  }
}

export const CONTACTS_KEPT: WithMailbox = {
  before: tied`Kontakty si ponecháme, abychom s vámi zůstali ve spojení. Pokud si přejete jejich smazání, napište nám na `,
  mailbox: 'personal-data',
}

/** The way to the other answer of the same question, under the button. */
export const OTHER_ANSWER = {
  leave: { label: tied`Jsem pořád v redakci`, text: tied`Zůstáváte v redakci?` },
  stay: { label: tied`Odcházím z redakce`, text: tied`Odcházíte, nebo si dáváte pauzu?` },
}
export const RETURN_NOT_WANTED = tied`Pokud už v redakci nejste, můžete stránku zavřít.`

export const DONE_TITLE: Record<ActivityAnswer, string> = {
  leave: tied`Děkujeme za spolupráci`,
  return: tied`Díky, že jste s námi`,
  stay: tied`Díky, že jste s námi`,
}

/**
 * How things stand, not who brought them about: the link shows the same to somebody an editor
 * marked in the meantime and to whoever opens it days later.
 */
export function doneLead(
  answer: ActivityAnswer,
  {
    hasRoles,
    leftOn,
    name,
  }: { hasRoles: boolean; leftOn: Temporal.PlainDate | null; name: string },
): string {
  if (answer === 'leave') {
    let outside =
      leftOn === null
        ? tied`${name} je mimo redakci.`
        : tied`${name} je od ${formatPlainDate(leftOn)} mimo redakci.`
    return hasRoles
      ? tied`${outside} Jméno ze stránky Redakce na webu zmizí do hodiny od změny.`
      : outside
  }
  let inside = tied`${name} je v redakci Vedneměsíčníku.`
  let shown =
    answer === 'return' && hasRoles
      ? tied`${inside} Jméno se na stránce Redakce na webu zobrazí do hodiny od změny.`
      : inside
  return tied`${shown} Nic dalšího dělat nemusíte.`
}

export const AFTER_LEAVING: readonly WithMailbox[] = [
  { before: tied`Pokud se budete chtít vrátit, napište nám na `, mailbox: 'newsroom' },
  { before: tied`O smazání kontaktů napište na `, mailbox: 'personal-data' },
]

export const EXPIRED_TITLE = tied`Odkaz už neplatí`

const EXPIRED_WAY_ON: Record<ActivityAnswer, string> = {
  leave: tied`Pokud chcete oznámit odchod nebo pauzu, napište nám prosím na `,
  return: tied`Pokud jste pořád v redakci, napište nám prosím na `,
  stay: tied`Pokud jste pořád v redakci a ještě jste neodpověděli, napište nám prosím na `,
}
export function expiredText(
  answer: ActivityAnswer,
  lastDay: Temporal.PlainDate | null,
): WithMailbox {
  let until = lastDay === null ? '' : tied`Odkaz platil naposledy ${formatPlainDate(lastDay)}. `
  return { before: until + EXPIRED_WAY_ON[answer], mailbox: 'newsroom' }
}

export const UNUSABLE_TITLE = tied`Tento odkaz nelze použít`
export const UNUSABLE_TEXT: WithMailbox = {
  before: tied`Pokud jste už odpověděli a na odpovědi nic neměníte, nemusíte nic dělat. Jinak otevřete odkaz v nejnovějším e-mailu, který vám od nás přišel. Když nepomůže, napište nám na `,
  mailbox: 'newsroom',
}
