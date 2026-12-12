import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The words of _Upravit schůzku_ once its date is confirmed (`14z`, `14aa`, `14ab`). */

export const DETAILS_TEXT = {
  byCalendar: tied`O změně dá pozvaným vědět Kalendář Google.`,
  /** Under `unavailable`: the next step leads away from the form. */
  copyNow: tied`Změny si zkopírujte teď. Až stránku otevřete znovu, už tu nebudou.`,
  date: 'Termín',
  /** After a deleted event, whose page says the rest (`14b`). */
  notSaved: tied`Změny se neuložily.`,
  over: tied`Schůzka mezitím proběhla. Změny se neuložily.`,
  refused: tied`Zkuste schůzku uložit znovu. Změny se neuložily. Při tomto pokusu nikomu nic neodešlo.`,
  /* Nothing about what was saved: an earlier save that lost its answer may have landed. */
  silent: tied`Zkuste schůzku uložit znovu později. Kalendář Google teď neodpovídá.`,
  unavailable: tied`Obraťte se na správce Schůzek. Při tomto pokusu se událost v kalendáři spolku nezměnila a nikomu nic neodešlo.`,
}

/** In place of the form once the event was deleted in the calendar: a date may be left to pick. */
export function deletedText(hasDateAhead: boolean): string {
  let deleted = tied`Událost byla mezitím smazána v kalendáři spolku a změny se neuložily.`
  return hasDateAhead
    ? `${tied`Vyberte termín znovu a potom schůzku upravte.`} ${deleted}`
    : deleted
}

/**
 * After a save that lost its answer: the calendar was read again and either does not hold the
 * change yet or does not answer. `hasGuests` is false while nobody but the organiser is invited,
 * so there was nobody for Google to tell.
 */
export function saveUnknownText(isCalendarAnswering: boolean, hasGuests: boolean): string {
  if (isCalendarAnswering) {
    let missing = tied`Zkuste schůzku uložit znovu. V kalendáři změna zatím není.`
    return hasGuests
      ? `${missing} ${tied`Není jasné, jestli pozvaným odešla zpráva o změně.`}`
      : missing
  }
  return hasGuests
    ? tied`Zkuste schůzku uložit znovu později. Kalendář Google teď neodpovídá, takže není jasné, jestli se událost změnila a zpráva o změně odešla.`
    : tied`Zkuste schůzku uložit znovu později. Kalendář Google teď neodpovídá, takže není jasné, jestli se událost změnila.`
}

/** While a cancellation waits for the calendar's answer. */
export function saveWaitsText(isCalendarAnswering: boolean): string {
  return isCalendarAnswering
    ? tied`Zkuste schůzku uložit znovu za 5 minut. Zatím není jasné, jestli se schůzka zrušila. Změny se neuložily.`
    : tied`Zkuste schůzku uložit znovu později. Kalendář Google teď neodpovídá, takže není jasné, jestli se schůzka zrušila. Změny se neuložily.`
}
