import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { NOTICES_PER_DAY } from '../../data/meetings.server.ts'
import type { LockChange } from '../../domain/meeting-edit.ts'
import type { VotingTomorrow } from '../../domain/meeting-form.ts'
import { emailsText, peopleDative } from '../../domain/public/counts.ts'
import type { SlotTotals } from '../../domain/votes.ts'

/* The words of _Upravit schůzku_ (`14f`, `14g`, `14n`–`14p`). */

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

/**
 * Over the buttons while the dates change: who is written to, the organiser never among them, or
 * that the day has too few e-mails left for it.
 */
export function datesChangedText(
  others: number,
  hasOrganiserVoted: boolean,
  remaining: number,
): string {
  if (others > remaining) return changesCapReason(others, remaining)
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

/** In place of the form when voting ended for good: a date still to come can be confirmed. */
export function votingOverText(hasDateAhead: boolean): string {
  return hasDateAhead
    ? tied`Vyberte schůzce termín nebo založte novou. Hlasování mezitím skončilo, prodloužit už nejde a změny se neuložily.`
    : tied`Založte novou schůzku. Hlasování mezitím skončilo, prodloužit už nejde a změny se neuložily.`
}

/** In place of the form when a date was confirmed while it stood open (`14n`). */
export const CONFIRMED_MEANWHILE_MESSAGE = tied`Přeneste změny do události v Kalendáři Google. Schůzka je mezitím potvrzená a změny se neuložily.`

/** The toast when nothing that was changed has a place in the calendar's event. */
export const ALREADY_CONFIRMED_MESSAGE = tied`Schůzka je už potvrzená. Změny se neuložily.`

/** The toast when voting ended for good and nothing was typed that is worth keeping. */
export const VOTING_OVER_MESSAGE = tied`Hlasování skončilo a prodloužit už nejde. Změny se neuložily.`

/** The box with what was typed, under the message in place of the form. */
export const UNSAVED_TITLE = tied`Co se neuložilo`

/**
 * Over a form drawn again because what it locks changed while it stood open (`14n`): what to do,
 * why nothing was saved, what came back and what stayed.
 */
export function locksChangedText(change: LockChange, hadRemovedDates: boolean): string {
  switch (change) {
    case 'first-vote':
      return tied`Zkontrolujte termíny a uložte schůzku znovu. Změny se neuložily, protože mezitím přišel první hlas. Délka a navržené termíny se už měnit nedají a jsou zase původní. Ostatní úpravy i nové termíny zůstaly.`
    case 'no-vote':
      return [
        tied`Zkontrolujte termíny a uložte schůzku znovu. Změny se neuložily, protože schůzka mezitím nemá žádný hlas. Délku i navržené termíny zase můžete měnit.`,
        hadRemovedDates ? tied`Termíny, které mají zmizet, odeberte znovu.` : '',
        tied`Ostatní úpravy i nové termíny zůstaly.`,
      ]
        .filter((sentence) => sentence !== '')
        .join(' ')
    case 'votes-hidden':
      return tied`Uložte schůzku znovu. Změny se neuložily, protože hlasy jsou mezitím skryté a znovu je zpřístupnit nejde. Ostatní úpravy zůstaly.`
  }
}

/** Over the form while a confirmation without an answer stands (`14k`, `14n`). */
export function confirmingText(isCalendarAnswering: boolean): string {
  return isCalendarAnswering
    ? tied`Uložte schůzku znovu za 5 minut. Změny se neuložily, protože aplikace zatím neví, jestli se termín schůzky potvrdil.`
    : tied`Uložte schůzku znovu později. Změny se neuložily. Kalendář Google teď neodpovídá a aplikace neví, jestli se termín schůzky potvrdil.`
}

/** What is left of the day's e-mails, and how many the changed dates would take. */
function changesCapReason(recipients: number, remaining: number): string {
  return remaining === 0
    ? tied`Dnes už za vás aplikace odeslala ${NOTICES_PER_DAY} e-mailů.`
    : tied`Dnes můžete poslat ještě ${emailsText(remaining)}. E-mail o změně termínů by se posílal ${peopleDative(recipients)}.`
}

/** Over the form: the e-mails about the dates would not fit into the day. */
export function changesCapText(
  recipients: number,
  remaining: number,
  tomorrow: VotingTomorrow,
): string {
  let step = {
    extendable: tied`Dnes uložte jen pozdější konec hlasování a termíny změňte zítra.`,
    over: tied`Vraťte termíny do původní podoby, ostatní úpravy můžete uložit hned. Změnit termíny už nepůjde, protože hlasování dnes končí.`,
    runs: tied`Termíny změňte zítra, ostatní úpravy můžete uložit hned.`,
  }[tomorrow]
  return `${step} ${changesCapReason(recipients, remaining)}`
}

/* The callout on the meeting's page with the addresses a changed-dates e-mail did not reach. */
export const CHANGES_FAILED_TEXT = {
  lead: tied`Dejte těmto lidem vědět o změně termínů. Odeslání e-mailu se nepodařilo potvrdit.`,
  once: tied`Adresy si zkopírujte teď. Až stránku otevřete znovu, už tu nebudou.`,
}
