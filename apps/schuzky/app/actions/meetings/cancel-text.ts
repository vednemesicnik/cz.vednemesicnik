import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The words of cancelling a meeting (`14q`, `14r`, `14t`, `14v`). */

export const CANCEL_TEXT = {
  action: 'Zrušit schůzku',
  already: tied`Schůzka je už zrušená.`,
  confirmed: tied`Schůzka se nezrušila. Mezitím se potvrdil její termín.`,
  done: tied`Schůzka je zrušená.`,
  final: tied`Zrušenou schůzku nejde obnovit. Termíny a hlasy uvidíte ještě 12 měsíců.`,
  notHeld: tied`Schůzka se nekoná.`,
  over: tied`Schůzku už nelze zrušit. Mezitím proběhla.`,
  pending: tied`Schůzka se ruší…`,
  title: 'Zrušit schůzku?',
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
