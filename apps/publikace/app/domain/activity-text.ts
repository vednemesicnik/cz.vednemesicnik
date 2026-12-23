/** The words of the page that takes the answer to the activity question (`22a`–`22f`). */

import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ActivityAnswer } from './activity-answer.ts'
import { formatPlainDate } from './time.ts'

/** A sentence that ends with an address: what comes before it, then the address and a full stop. */
export type WithMailbox = { before: string; mailbox: 'newsroom' | 'personal-data' }

/** Whose link it is, above the heading: two people may read one mailbox. */
export function linkOf(name: string): string {
  return `Jméno: ${name}`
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

const LEAVING = tied`Odejít můžete i na čas. Odchod platí hned po potvrzení.`

/** What the button does, before it is pressed. Only somebody with a role is on the web. */
export function waitingLead(
  answer: ActivityAnswer,
  { hasRoles, leftOn }: { hasRoles: boolean; leftOn: Temporal.PlainDate | null },
): string {
  switch (answer) {
    case 'leave':
      return hasRoles ? tied`${LEAVING} Jméno ze stránky Redakce na webu zmizí do hodiny.` : LEAVING
    case 'return': {
      let since =
        leftOn === null
          ? tied`Proto vás teď vedeme mimo redakci.`
          : tied`Od ${formatPlainDate(leftOn)} vás proto vedeme mimo redakci.`
      let back = tied`Na náš dotaz nepřišla odpověď. ${since} Po potvrzení vás vrátíme do redakce.`
      return hasRoles ? tied`${back} Jméno se na stránce Redakce na webu zobrazí do hodiny.` : back
    }
    case 'stay':
      return tied`Potvrďte prosím, že jste pořád v redakci Vedneměsíčníku.`
  }
}

/** What stays on the roster after leaving, and why. */
export function recordKept(hasRoles: boolean): WithMailbox {
  let kept = hasRoles ? tied`jméno, role a e-mailové adresy` : tied`jméno a e-mailové adresy`
  return {
    before: tied`Vaše ${kept} si necháme pro případ, že se budete chtít vrátit. O jejich výmaz můžete požádat na `,
    mailbox: 'personal-data',
  }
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

/* True on any later day too, when the page has long changed. */
const WEB_FOLLOWS = tied`Změny se na stránce Redakce na webu projeví do hodiny.`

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
    return hasRoles ? `${outside} ${WEB_FOLLOWS}` : outside
  }
  let inside = tied`${name} je v redakci Vedneměsíčníku.`
  let shown = answer === 'return' && hasRoles ? `${inside} ${WEB_FOLLOWS}` : inside
  return tied`${shown} Nic dalšího dělat nemusíte.`
}

export const AFTER_LEAVING: readonly WithMailbox[] = [
  { before: tied`Pokud se budete chtít vrátit, napište nám na `, mailbox: 'newsroom' },
  { before: tied`O výmaz svých údajů můžete požádat na `, mailbox: 'personal-data' },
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
  let until = lastDay === null ? '' : tied`Odkaz platil do ${formatPlainDate(lastDay)}. `
  return { before: until + EXPIRED_WAY_ON[answer], mailbox: 'newsroom' }
}

export const UNUSABLE_TITLE = tied`Tento odkaz nelze použít`
export const UNUSABLE_TEXT: WithMailbox = {
  before: tied`Pokud jste už odpověděli a svou odpověď nechcete měnit, nemusíte nic dělat. Jinak zkuste odkaz v posledním e-mailu o vašem působení v redakci. Pokud ani ten nefunguje, napište nám na `,
  mailbox: 'newsroom',
}
