import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { NOTICES_PER_DAY } from '../../data/meetings.server.ts'
import type { LockChange } from '../../domain/meeting-edit.ts'
import { emailsText } from '../../domain/public/counts.ts'
import type { VotingTomorrow } from '../../domain/voting-extension.ts'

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
  if (others > remaining) {
    return sentences(
      tied`S těmito termíny dnes schůzku nelze uložit.`,
      changesCapReason(others, remaining),
    )
  }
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
    ? tied`Vyberte termín nebo založte novou schůzku. Hlasování mezitím skončilo, prodloužit už nejde a změny se neuložily.`
    : tied`Založte novou schůzku. Hlasování mezitím skončilo, prodloužit už nejde a změny se neuložily.`
}

/**
 * In place of the form when a date was confirmed while it stood open (`14n`). The way on is named
 * only while the menu has it: not once the event ended, nor while a cancellation waits.
 */
export function confirmedMeanwhileText(canEditDetails: boolean): string {
  return canEditDetails
    ? `${notSavedText(ALREADY_CONFIRMED_MESSAGE)} ${tied`Název, popis a místo můžete změnit přes „Upravit schůzku“ v nabídce „⋯“ u schůzky.`}`
    : notSavedText(ALREADY_CONFIRMED_MESSAGE)
}

/* Why an edit came too late (`14n`): alone in a toast when nothing was changed, otherwise with
   `NOT_SAVED_MESSAGE` behind it. */
export const ALREADY_CONFIRMED_MESSAGE = tied`Schůzka je už potvrzená.`
/** No step: who cancelled the meeting, in another tab, knows what comes next. */
export const ALREADY_CANCELLED_MESSAGE = tied`Schůzka je už zrušená.`
/** Only for an unchanged form: a changed one comes back under `VOTING_ENDED_MESSAGE`. */
export const VOTING_ENDED_REASON = tied`Hlasování mezitím skončilo.`
export const VOTING_OVER_MESSAGE = tied`Hlasování skončilo a prodloužit už nejde.`

/** Said only when something was changed, a text that was emptied included. */
export const NOT_SAVED_MESSAGE = tied`Změny se neuložily.`

/** `reason` with what it did to the changes. */
export function notSavedText(reason: string): string {
  return `${reason} ${NOT_SAVED_MESSAGE}`
}

/** The box with what was typed, under the message in place of the form. */
export const UNSAVED_TITLE = tied`Co se neuložilo`

/**
 * Over a form drawn again because what it locks changed while it stood open (`14n`): what to do,
 * why nothing was saved, what came back and what stayed.
 */
export function locksChangedText(
  change: LockChange,
  { hasRemoved, hasRewritten }: { hasRemoved: boolean; hasRewritten: boolean },
): string {
  switch (change) {
    case 'first-vote':
      return sentences(
        tied`Zkontrolujte termíny a uložte schůzku znovu. Mezitím přišel první hlas, takže se změny neuložily. Délka i původní termíny jsou zpět.`,
        hasRewritten && tied`Přepsané časy najdete mezi novými termíny.`,
        tied`Ostatní úpravy ve formuláři zůstaly.`,
      )
    case 'no-vote':
      return sentences(
        tied`Zkontrolujte termíny a uložte schůzku znovu. Schůzka už nemá žádný hlas, proto se změny neuložily. Délku i termíny můžete zase měnit.`,
        hasRemoved && tied`Znovu odeberte termíny, které nechcete ponechat.`,
        tied`Ostatní úpravy i nové termíny ve formuláři zůstaly.`,
      )
    case 'votes-hidden':
      return tied`Uložte schůzku znovu. Změny se neuložily. Hlasy ostatních teď vidíte jen vy a už je nelze znovu zpřístupnit. Ostatní úpravy ve formuláři zůstaly.`
  }
}

/** The sentences that hold, in their order. */
function sentences(...parts: (string | false)[]): string {
  return parts.filter((part) => part !== false).join(' ')
}

/** Over the form while a confirmation without an answer stands (`14k`, `14n`). */
export function confirmingText(isCalendarAnswering: boolean, hasChange: boolean): string {
  let reason = isCalendarAnswering
    ? tied`Zkuste schůzku uložit znovu za 5 minut. Zatím není jasné, jestli se termín schůzky potvrdil.`
    : tied`Zkuste schůzku uložit znovu později. Kalendář Google teď neodpovídá, takže není jasné, jestli se termín schůzky potvrdil.`
  return hasChange ? notSavedText(reason) : reason
}

/** How many e-mails the changed dates would take, and what is left of the day's. */
function changesCapReason(recipients: number, remaining: number): string {
  return sentences(
    tied`O změně termínů je potřeba poslat ${emailsText(recipients)}.`,
    remaining === 0
      ? tied`Dnes už za vás aplikace odeslala ${NOTICES_PER_DAY} e-mailů.`
      : tied`Dnes můžete poslat ještě ${emailsText(remaining)}.`,
  )
}

/**
 * Over the form: the e-mails about the dates would not fit into the day. Only somebody's vote
 * makes one leave, so the dates in question are new rows and marks of _Odebrat_, and the sentence
 * says how to take back those the form has: with them nothing else can be saved.
 */
export function changesCapText({
  hasAdded,
  hasRemoved,
  recipients,
  remaining,
  tomorrow,
}: {
  hasAdded: boolean
  hasRemoved: boolean
  recipients: number
  remaining: number
  tomorrow: VotingTomorrow
}): string {
  let undo =
    hasAdded && hasRemoved
      ? tied`Odstraňte nové termíny a u odebraných zvolte „Vrátit“.`
      : hasAdded
        ? tied`Odstraňte nové termíny.`
        : hasRemoved && tied`U odebraných termínů zvolte „Vrátit“.`
  let step = {
    extendable: tied`V poli „Hlasovat do“ nastavte pozdější datum a schůzku uložte. Termíny změňte zítra.`,
    over: tied`Ostatní úpravy můžete uložit hned. Hlasování dnes končí a nejde prodloužit.`,
    runs: tied`Ostatní úpravy můžete uložit hned. Termíny změňte zítra.`,
  }[tomorrow]
  return sentences(undo, step, tied`Změny se neuložily.`, changesCapReason(recipients, remaining))
}
