import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { atTime, calendarDate } from '../../domain/time.ts'

/* The words of cancelling a meeting (`14q`–`14t`, `14v`; copy thread `rmgt4g21`). */

export const CANCEL_TEXT = {
  action: 'Zrušit schůzku',
  /* What opens the dialog; `action` is the dialog's own button. */
  ask: 'Zrušit schůzku…',
  already: tied`Schůzka je už zrušená.`,
  byCalendar: tied`O zrušení dá pozvaným vědět Kalendář Google.`,
  done: tied`Schůzka je zrušená.`,
  final: tied`Zrušenou schůzku nejde obnovit. Termíny a hlasy uvidíte ještě 12 měsíců.`,
  notHeld: tied`Schůzka se nekoná.`,
  over: tied`Schůzku už nelze zrušit. Mezitím proběhla.`,
  pending: tied`Schůzka se ruší…`,
  refused: tied`Zkuste schůzku zrušit znovu. Schůzka i událost v kalendáři dál platí a nikomu nic neodešlo.`,
  title: 'Zrušit schůzku?',
  unavailable: tied`Obraťte se na správce Schůzek. Událost v kalendáři spolku teď nelze smazat. Schůzka dál platí a nikomu nic neodešlo.`,
}

/**
 * Who the app writes to (`14q`): everybody invited but the organiser, and that those without a vote
 * are among them, since an e-mail about changed dates goes to voters only.
 */
export function cancelRecipientsText(recipients: number, withoutVote: number): string {
  if (recipients === 0) {
    return tied`Kromě vás není nikdo pozvaný. E-mail o zrušení proto neodejde.`
  }
  if (recipients === 1) {
    return withoutVote === 0
      ? tied`Aplikace pošle e-mail o zrušení 1 dalšímu pozvanému.`
      : tied`Aplikace pošle e-mail o zrušení 1 dalšímu pozvanému bez hlasu.`
  }
  return withoutVote === 0
    ? tied`Aplikace pošle e-mail o zrušení ${recipients} dalším pozvaným.`
    : tied`Aplikace pošle e-mail o zrušení ${recipients} dalším pozvaným, i těm, kteří nehlasovali.`
}

/**
 * While voting with the open link on: the organiser posted it where nobody hears of the
 * cancellation, since who holds only the link gets no e-mail.
 */
export function cancelOpenLinkText(recipients: number): string {
  return recipients === 0
    ? tied`Otevřený odkaz ukáže, že je schůzka zrušená.`
    : tied`Otevřený odkaz ukáže, že je schůzka zrušená. Kdo má jen odkaz a není mezi pozvanými, e-mail nedostane.`
}

/** At the top of the dialog while a confirmation without an answer stands (`14r`). */
export function cancellingWaitsText(isCalendarAnswering: boolean): string {
  return isCalendarAnswering
    ? tied`Zkuste schůzku zrušit znovu za 5 minut. Zatím není jasné, jestli se termín schůzky potvrdil. Schůzka se nezrušila.`
    : tied`Zkuste schůzku zrušit znovu později. Kalendář Google teď neodpovídá, takže není jasné, jestli se termín schůzky potvrdil. Schůzka se nezrušila.`
}

/**
 * After a delete of the event that lost its answer: in the dialog (`14r`) and on the meeting's page
 * until it is known (`14s`).
 */
export function cancelUnknownText(isCalendarAnswering: boolean): string {
  return isCalendarAnswering
    ? tied`Zkuste schůzku zrušit znovu. Zatím není jasné, jestli se událost smazala a zrušení odešlo.`
    : tied`Zkuste schůzku zrušit znovu později. Kalendář Google teď neodpovídá, takže není jasné, jestli se událost smazala a zrušení odešlo.`
}

/** When the organiser sent the attempt nobody knows the end of (`14s`). */
export function cancelAttemptText(sentAt: Temporal.Instant): string {
  return tied`Pokus o zrušení ${calendarDate(sentAt)} ${atTime(sentAt)}.`
}

/** On the meeting's page once the event turned out to be there still (`14s`). */
export function cancelAttemptFailedText(sentAt: Temporal.Instant): string {
  return tied`Zkuste schůzku zrušit znovu. Pokus o zrušení ${calendarDate(sentAt)} ${atTime(sentAt)} se nezdařil. Schůzka dál platí a nikomu nic neodešlo.`
}

/** The toast's second line: how many cancellation e-mails left (`14t`). */
export function cancellationsSentText(sent: number): string {
  return sent === 1
    ? tied`E-mail o zrušení odešel 1 člověku.`
    : tied`E-mail o zrušení odešel ${sent} lidem.`
}

/** Under _Schůzka se nekoná._, the date the meeting had (`14v`). */
export function cancelledDateText(date: string): string {
  return tied`Zrušený termín: ${date}`
}
