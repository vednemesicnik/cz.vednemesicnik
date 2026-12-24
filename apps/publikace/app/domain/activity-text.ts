/**
 * The words of the page that takes the answer to the activity question (`22a`–`22f`). They never say
 * _v redakci_ of the person asked: a proofreader or an illustrator need not see themselves there. Whoever
 * is in the newsroom is to them part of the magazine's _tým_.
 */

import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { ActivityAnswer } from './activity-answer.ts'
import { formatPlainDate } from './time.ts'

/** A sentence that ends with an address: what comes before it, then the address and a full stop. */
export type WithMailbox = { before: string; mailbox: 'newsroom' | 'personal-data' }

/** Whose link it is, above the heading: the e-mail names nobody and may have been forwarded. */
export function linkOf(name: string): string {
  return `Jméno: ${name}`
}

export const GREETING = tied`Dobrý den,`

const WHY_ASKED = tied`čas od času se ptáme, s kým můžeme při přípravě časopisu dál počítat.`

/** Why the magazine writes, between the greeting and the question. */
export function waitingReason(
  answer: ActivityAnswer,
  outsideSince: Temporal.PlainDate | null,
): string {
  if (answer !== 'return') return WHY_ASKED
  let since =
    outsideSince === null
      ? tied`Proto vás teď nepočítáme do týmu Vedneměsíčníku.`
      : tied`Od ${formatPlainDate(outsideSince)} vás proto už nepočítáme do týmu Vedneměsíčníku.`
  return tied`na náš dotaz, jestli chcete pokračovat, nám nepřišla odpověď. ${since}`
}

export const WAITING_TITLE: Record<ActivityAnswer, string> = {
  leave: tied`Chcete odejít, nebo si dát pauzu?`,
  return: tied`Chcete se k nám vrátit?`,
  stay: tied`Chcete s Vedneměsíčníkem pokračovat?`,
}

export const CONFIRM_LABEL: Record<ActivityAnswer, string> = {
  leave: 'Potvrdit odchod',
  return: tied`Chci se vrátit`,
  stay: 'Chci pokračovat',
}
export const CONFIRM_PENDING_LABEL = 'Ukládá se…'

const LEAVING = tied`V obou případech platí odchod hned po potvrzení tlačítkem.`
const RETURNING = tied`Jakmile odpověď potvrdíte tlačítkem, budete zase součástí týmu Vedneměsíčníku.`

/** What the answer means, under the question. Only somebody with a role is on the web. */
export function waitingLead(answer: ActivityAnswer, hasRoles: boolean): string {
  switch (answer) {
    case 'leave':
      return hasRoles ? tied`${LEAVING} Jméno ze stránky Redakce na webu zmizí do hodiny.` : LEAVING
    case 'return':
      return hasRoles
        ? tied`${RETURNING} Jméno se na stránce Redakce na webu zobrazí do hodiny.`
        : RETURNING
    case 'stay':
      return tied`Pokračovat můžete, i když se teď na přípravě časopisu nepodílíte.`
  }
}

/** The thanks above the button; whoever does not want to come back only closes the page. */
export const WAITING_THANKS: Record<ActivityAnswer, string | null> = {
  leave: tied`Děkujeme, že nám dáte vědět.`,
  return: null,
  stay: tied`Děkujeme, že nám dáte vědět. Odpověď platí až po potvrzení tlačítkem.`,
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
  leave: { label: 'Chci pokračovat', text: tied`Chcete s námi pokračovat?` },
  stay: { label: 'Odcházím', text: tied`Odcházíte, nebo si dáváte pauzu?` },
}
export const RETURN_NOT_WANTED = tied`Pokud se nechcete vrátit, můžete stránku zavřít.`

export const DONE_TITLE: Record<ActivityAnswer, string> = {
  leave: tied`Děkujeme za spolupráci`,
  return: tied`Díky, že jste s námi`,
  stay: tied`Díky, že jste s námi`,
}

/* True on any later day too, when the page has long changed. */
export const WEB_FOLLOWS = tied`Změny se na stránce Redakce na webu projeví do hodiny.`

/**
 * How things stand, not who brought them about: the link shows the same to somebody an editor
 * marked in the meantime and to whoever opens it days later.
 */
export function doneLead(
  answer: ActivityAnswer,
  {
    hasRoles,
    outsideSince,
    name,
  }: { hasRoles: boolean; outsideSince: Temporal.PlainDate | null; name: string },
): string {
  if (answer === 'leave') {
    let outside =
      outsideSince === null
        ? tied`${name} už není součástí týmu Vedneměsíčníku.`
        : tied`${name} od ${formatPlainDate(outsideSince)} není součástí týmu Vedneměsíčníku.`
    return hasRoles ? `${outside} ${WEB_FOLLOWS}` : outside
  }
  let inside = tied`${name} je součástí týmu Vedneměsíčníku.`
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
  return: tied`Pokud se chcete k Vedneměsíčníku vrátit, napište nám prosím na `,
  stay: tied`Pokud chcete s Vedneměsíčníkem pokračovat a ještě od vás nemáme odpověď, napište nám prosím na `,
}
export function expiredText(
  answer: ActivityAnswer,
  lastDay: Temporal.PlainDate | null,
): WithMailbox {
  let until = lastDay === null ? '' : tied`Odkaz platil do ${formatPlainDate(lastDay)}. `
  return { before: until + EXPIRED_WAY_ON[answer], mailbox: 'newsroom' }
}

export const UNUSABLE_TITLE = tied`Tenhle odkaz nefunguje`
export const UNUSABLE_TEXT: WithMailbox = {
  before: tied`Pokud už od vás máme odpověď a nechcete ji měnit, nemusíte nic dělat. Jinak zkuste odkaz v posledním e-mailu o vašem pokračování s Vedneměsíčníkem. Pokud ani ten nefunguje, napište nám prosím na `,
  mailbox: 'newsroom',
}
