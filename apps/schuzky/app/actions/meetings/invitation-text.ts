import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { NOTICES_PER_DAY } from '../../data/meetings.server.ts'
import {
  counted,
  emailsText,
  invitationsGenitive,
  peopleDative,
} from '../../domain/public/counts.ts'
import { emptyGroupsText } from '../../domain/public/invitees.ts'
import type { VotingTomorrow } from '../../domain/voting-extension.ts'

/* The words about invitations sent, from _Nová schůzka_ (`12a`) and _Pozvat další_ (`14m`). */

/** `Pozvánky odešly 8 lidem.`: the invitations that left, the organiser's own never among them. */
export function sentMessage(sent: number): string {
  return `${sent === 1 ? 'Pozvánka odešla' : 'Pozvánky odešly'} ${peopleDative(sent)}.`
}

/**
 * What failed first, so a reader who stops after one sentence knows why the toast is red. The app
 * knows only that nothing confirmed the send, so it does not say the e-mail did not leave.
 */
function partlySent(sent: number, failed: number): string {
  return tied`U ${invitationsGenitive(failed)} se nepodařilo potvrdit odeslání. ${sentMessage(sent)}`
}

/** Some of a new meeting's invitations did not leave; the meeting stands. */
export function partlySentMessage(sent: number, failed: number): string {
  return sent === 0
    ? tied`Schůzka je založená. Odeslání žádné z pozvánek se nepodařilo potvrdit.`
    : partlySent(sent, failed)
}

/** The second line of a toast about unsent invitations: the way that reaches those people. */
export const REMIND_UNREACHED = tied`Tlačítkem „Připomenout“ pošlete odkaz všem bez hlasu kromě sebe.`

/** At the field, where the group is off the allow-list. */
export function groupRefusedMessage(email: string): string {
  return tied`Odeberte z pozvaných skupinu „${email}“. Tuto skupinu nelze pozvat.`
}

/**
 * At the field, where an address on the domain is nobody in the directory. Google says the same of
 * a typing error, of somebody's second address and of a group that keeps its members to itself, so
 * the sentence claims nothing and says what to do about each.
 */
export function unknownAddressMessage(email: string): string {
  return tied`Zkontrolujte adresu ${email}. U člověka použijte jeho hlavní e-mailovou adresu. Pokud jde o skupinu, zvěte lidi z ní jednotlivě.`
}

export const INVITE_TEXT = {
  alreadyCancelled: tied`Schůzka je už zrušená. Žádná pozvánka neodešla.`,
  alreadyConfirmed: tied`Schůzka je už potvrzená. Žádná pozvánka k hlasování neodešla.`,
  everybodyInvited: tied`Žádná pozvánka neodešla. Všichni z výběru už mezi pozvanými jsou.`,
  groupUnavailable: tied`Zkuste skupinu pozvat později nebo místo ní zadejte e-mailové adresy jednotlivých lidí. Adresář spolku teď není dostupný.`,
  nobodyChosen: tied`Pozvěte aspoň jednoho člověka nebo skupinu.`,
  note: tied`Pozvánka se pošle jen nově pozvaným. Bude v ní aktuální seznam termínů i konec hlasování.`,
  votingEnded: tied`Prodlužte hlasování v nabídce „⋯“ u schůzky a pozvěte lidi znovu. Hlasování mezitím skončilo a žádná pozvánka neodešla.`,
  votingOver: tied`Hlasování skončilo a prodloužit už nejde. Žádná pozvánka neodešla.`,
}

/** At the field: the groups chosen are all empty, and nobody else is. */
export function onlyEmptyGroupsText(groups: number): string {
  return tied`Vyberte člověka nebo jinou skupinu. ${emptyGroupsText(groups)}`
}

/** The toast when some of the people invited later got no e-mail: they are invited all the same. */
export function partlyInvitedMessage(sent: number, failed: number): string {
  if (sent > 0) return partlySent(sent, failed)
  return failed === 1
    ? tied`Odeslání pozvánky se nepodařilo potvrdit.`
    : tied`Všichni z výběru jsou mezi pozvanými. Odeslání žádné z nových pozvánek se nepodařilo potvrdit.`
}

/** The toast's second line: why fewer invitations left than people were chosen. */
export function skippedText(skipped: number): string {
  let were = counted(skipped, 'byl', 'byli', 'bylo')
  return tied`Z vybraných už ${were} mezi pozvanými ${skipped} ${counted(skipped, 'člověk', 'lidé', 'lidí')}.`
}

/** Over the form while a confirmation without an answer stands (`14k`). */
export function invitingWaitsText(isCalendarAnswering: boolean): string {
  return isCalendarAnswering
    ? tied`Zkuste lidi pozvat znovu za 5 minut. Zatím není jasné, jestli se termín schůzky potvrdil. Pozvánky k hlasování neodešly.`
    : tied`Zkuste lidi pozvat znovu později. Kalendář Google teď neodpovídá, takže není jasné, jestli se termín schůzky potvrdil. Pozvánky k hlasování neodešly.`
}

/** Over the form: the day has fewer e-mails left than the selection needs. */
export function inviteCapText(
  recipients: number,
  remaining: number,
  tomorrow: VotingTomorrow,
): string {
  let step = {
    extendable: tied`Vyberte méně lidí. Pokud chcete pozvat všechny zítra, na stránce „Upravit schůzku“ posuňte datum v poli „Hlasovat do“.`,
    over: tied`Vyberte méně lidí. Hlasování dnes končí a nejde prodloužit.`,
    runs: tied`Vyberte méně lidí nebo pozvěte všechny vybrané zítra.`,
  }[tomorrow]
  return `${step} ${tied`Dnes můžete poslat ještě ${emailsText(remaining)}. Pozvánka by odešla ${peopleDative(recipients)}.`}`
}

/**
 * In place of the form: none of the day's e-mails is left. After a send the selection is gone, so
 * it says what came of it.
 */
export function inviteSpentText(tomorrow: VotingTomorrow, isAfterSend: boolean): string {
  let step = {
    extendable: tied`Na stránce „Upravit schůzku“ posuňte datum v poli „Hlasovat do“ a další lidi pozvěte zítra.`,
    over: tied`Další lidi už pozvat nejde. Hlasování dnes končí a nejde prodloužit.`,
    runs: tied`Pozvěte další lidi zítra.`,
  }[tomorrow]
  let spent = `${step} ${tied`Dnes už za vás aplikace odeslala ${NOTICES_PER_DAY} e-mailů.`}`
  return isAfterSend ? `${spent} ${tied`Žádná pozvánka neodešla.`}` : spent
}
