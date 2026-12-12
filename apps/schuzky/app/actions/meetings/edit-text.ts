import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { clockTime } from '../../domain/time.ts'
import type { SlotTotals } from '../../domain/votes.ts'

/*
 * The words of _Upravit schůzku_ (`14f`, `14g`), as the copywriter settled them (`9h5vb7xl`,
 * `hoojcda3`, `bj3isqte`).
 */

/** Under _Pozvaní vidí, jak hlasovali ostatní_ while nobody has voted (`12a`, `14f`). */
export const VOTES_HINT = tied`Když jsou hlasy vidět, pozvaní snáz najdou společný termín. Při vypnuté volbě vidíte hlasy ostatních jen vy.`

export const EDIT_TEXT = {
  datesHint: tied`Pro změnu dne nebo času přidejte nový termín a původní odeberte.`,
  datesUnchanged: tied`E-mail neodejde. Změnu pozvaní uvidí na stránce schůzky.`,
  descriptionHint: tied`Prostý text, nejvýš 1 000 znaků.`,
  lengthHint: tied`Po prvním hlasu se nemění.`,
  saved: tied`Schůzka je uložená.`,
  votesHidden: tied`Hlasy ostatních vidíte jen vy. Po prvním hlasu je už nelze znovu zpřístupnit.`,
  votesVisible: tied`Pokud volbu vypnete a změnu uložíte, hlasy ostatních už uvidíte jen vy. Znovu je zpřístupnit nepůjde.`,
}

/** Under the title once somebody has voted: what is locked and why. */
export function lockedLead(voted: number, invited: number): string {
  return tied`Hlasovalo ${voted} z ${invited}. Délku schůzky ani den a čas navržených termínů už nelze změnit. Hlasy platí pro konkrétní čas.`
}

/** `4 Můžu · 1 Když to bude nutné · 0 Nemůžu`: it breaks between the choices only. */
export function totalsText({ maybe, no, yes }: SlotTotals): string {
  return [`${yes} Můžu`, `${maybe} Když to bude nutné`, `${no} Nemůžu`]
    .map((part) => part.replaceAll(' ', '\u00a0'))
    .join('\u00a0· ')
}

/** What saving does to a date marked _Odebrat_, and what it costs. */
export function removalText(votes: number): string {
  let removal = tied`Po uložení se termín odebere.`
  if (votes === 0) return removal
  if (votes === 1) return `${removal} ${tied`Smaže se 1 hlas.`}`
  return votes <= 4
    ? `${removal} ${tied`Smažou se ${votes} hlasy.`}`
    : `${removal} ${tied`Smaže se ${votes} hlasů.`}`
}

/** Over the buttons while the dates change: who is written to, the organiser never among them. */
export function datesChangedText(others: number, hasOrganiserVoted: boolean): string {
  if (others === 1) {
    return tied`Po uložení odejde e-mail o změně termínů 1 dalšímu pozvanému, který už hlasoval.`
  }
  if (others > 1) {
    return tied`Po uložení odejde e-mail o změně termínů ${others} dalším pozvaným, kteří už hlasovali.`
  }
  return hasOrganiserVoted
    ? tied`Kromě vás zatím nikdo nehlasoval. E-mail o změně termínů proto neodejde.`
    : tied`Zatím nikdo nehlasoval. E-mail o změně termínů proto neodejde.`
}

/** The toast's second line: how many changed-dates e-mails left. */
export function changesSentText(sent: number): string {
  return sent === 1
    ? tied`E-mail o změně termínů odešel 1 člověku.`
    : tied`E-mail o změně termínů odešel ${sent} lidem.`
}

/** Over the form when voting ended while it stood open and can still be extended (`14g`). */
export const VOTING_ENDED_MESSAGE = tied`Prodlužte hlasování v nabídce „⋯“ u schůzky a upravte schůzku znovu. Hlasování mezitím skončilo a změny se neuložily.`

/** Over the addresses a changed-dates e-mail did not reach (`14g`). */
export const CHANGES_FAILED_MESSAGE = tied`Dejte lidem uvedeným níže vědět o změně termínů. Schůzka je uložená. Odeslání e-mailu se nepodařilo potvrdit.`

/** Over the form: voting ended while it stood open, and no day is left to extend it to. */
export const VOTING_OVER_MESSAGE = tied`Hlasování mezitím skončilo a změny se neuložily.`

/** Over the form: a date was confirmed while it stood open. */
export const CONFIRMED_MEANWHILE_MESSAGE = tied`Upravte událost v Kalendáři Google. Schůzka je mezitím potvrzená a změny se neuložily.`

/** Over a form drawn again because what it locks changed while it stood open. */
export const LOCKS_CHANGED_MESSAGE = tied`Zkontrolujte formulář a uložte ho znovu. Hlasování se mezitím změnilo a změny se neuložily.`

/** Over the form while a confirmation without an answer stands; `knownBy` when it is known. */
export function confirmingText(knownBy: Temporal.Instant | null): string {
  return knownBy === null
    ? tied`Zkuste to znovu později. Kalendář Google neodpovídá a není jasné, jestli je termín potvrzený.`
    : tied`Zkuste to znovu po ${clockTime(knownBy)}. Zatím není jasné, jestli je termín potvrzený.`
}

/** Over the form: the e-mails about the dates would not fit into the day. */
export function changesCapText(recipients: number, remaining: number): string {
  return tied`Uložte změnu termínů zítra. E-mail by měl odejít ${recipients} lidem a dnes jich může odejít ještě ${remaining}.`
}
