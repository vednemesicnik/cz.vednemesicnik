import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { NOTICES_PER_DAY } from '../../data/meetings.server.ts'
import type { VotingTomorrow } from '../../domain/meeting-form.ts'
import { counted, emailsText, invitationsText, peopleDative } from '../../domain/public/counts.ts'

/* The words about invitations sent, from _Nová schůzka_ (`12a`) and _Pozvat další_ (`14m`). */

/** `Pozvánky odešly 8 lidem.`: the invitations that left, the organiser's own never among them. */
export function sentMessage(sent: number): string {
  return `${sent === 1 ? 'Pozvánka odešla' : 'Pozvánky odešly'} ${peopleDative(sent)}.`
}

/** What failed first, so a reader who stops after one sentence knows why the toast is red. */
function partlySent(sent: number, failed: number): string {
  return `${invitationsText(failed)} se nepodařilo odeslat. ${sentMessage(sent)}`
}

/** Some of a new meeting's invitations did not leave; the meeting stands. */
export function partlySentMessage(sent: number, failed: number): string {
  if (sent === 0) return 'Schůzka je založená. Žádnou pozvánku se nepodařilo odeslat.'
  return partlySent(sent, failed)
}

export const INVITE_TEXT = {
  alreadyConfirmed: tied`Schůzka je už potvrzená. Žádná pozvánka neodešla.`,
  everybodyInvited: tied`Žádná pozvánka neodešla. Všichni z výběru už mezi pozvanými jsou.`,
  groupUnavailable: tied`Zkuste skupinu pozvat později nebo místo ní zadejte e-mailové adresy jednotlivých lidí. Adresář spolku teď není dostupný.`,
  nobodyChosen: tied`Vyberte aspoň jednoho člověka nebo skupinu.`,
  note: tied`E-mail dostanou jen nově pozvaní. Budou v něm termíny a konec hlasování, které platí teď.`,
  remindUnreached: tied`Odkaz jim pošlete tlačítkem Připomenout.`,
  votingEnded: tied`Prodlužte hlasování v nabídce „⋯“ u schůzky a pozvěte lidi znovu. Hlasování mezitím skončilo a žádná pozvánka neodešla.`,
  votingOver: tied`Hlasování skončilo a prodloužit už nejde. Žádná pozvánka neodešla.`,
}

/** The toast when some of the people invited later got no e-mail: they are invited all the same. */
export function partlyInvitedMessage(sent: number, failed: number): string {
  return sent === 0
    ? tied`Lidé jsou mezi pozvanými. Žádnou pozvánku se nepodařilo odeslat.`
    : partlySent(sent, failed)
}

/** The toast's second line: why fewer invitations left than people were chosen. */
export function skippedText(skipped: number): string {
  let were = counted(skipped, 'byl', 'byli', 'bylo')
  return tied`Z vybraných už ${were} mezi pozvanými ${skipped} ${counted(skipped, 'člověk', 'lidé', 'lidí')}.`
}

/** Over the form while a confirmation without an answer stands (`14k`). */
export function invitingWaitsText(isCalendarAnswering: boolean): string {
  return isCalendarAnswering
    ? tied`Pozvěte lidi znovu za 5 minut. Aplikace zatím neví, jestli se termín schůzky potvrdil, a žádnou pozvánku neposlala.`
    : tied`Pozvěte lidi znovu později. Kalendář Google teď neodpovídá a aplikace neví, jestli se termín schůzky potvrdil. Žádná pozvánka neodešla.`
}

/** Over the form: the day has fewer e-mails left than the selection needs. */
export function inviteCapText(
  recipients: number,
  remaining: number,
  tomorrow: VotingTomorrow,
): string {
  let step = {
    extendable: tied`Vyberte méně lidí, nebo prodlužte hlasování a ostatní pozvěte zítra.`,
    over: tied`Vyberte méně lidí. Hlasování dnes končí a zítra už pozvat nikoho nepůjde.`,
    runs: tied`Vyberte méně lidí nebo ostatní pozvěte zítra.`,
  }[tomorrow]
  return `${step} ${tied`Dnes můžete poslat ještě ${emailsText(remaining)}. Pozvánka by se posílala ${peopleDative(recipients)}.`}`
}

/** In place of the form: none of the day's e-mails is left. */
export function inviteSpentText(tomorrow: VotingTomorrow): string {
  let step = {
    extendable: tied`Prodlužte hlasování a další lidi pozvěte zítra.`,
    over: tied`Další lidi už pozvat nepůjde, protože hlasování dnes končí.`,
    runs: tied`Pozvěte další lidi zítra.`,
  }[tomorrow]
  return `${step} ${tied`Dnes už za vás aplikace odeslala ${NOTICES_PER_DAY} e-mailů.`}`
}
