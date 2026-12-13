import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { ALREADY_CANCELLED_MESSAGE, NOT_SAVED_MESSAGE, notSavedText } from './edit-text.ts'

/* The words of _Upravit schůzku_ once its date is confirmed (`14z`, `14aa`, `14ab`; copy thread
   `x558xu59`). */

export const DETAILS_TEXT = {
  alreadyCancelled: ALREADY_CANCELLED_MESSAGE,
  byCalendar: tied`O změně dá pozvaným vědět Kalendář Google.`,
  /**
   * Under `unavailable`: the next step leads away from the form. Only the form is lost for certain:
   * an earlier save may land yet, and then some of what was typed stands here.
   */
  copyNow: tied`Změny si teď zkopírujte. Rozepsaný formulář se neuchová.`,
  date: 'Termín',
  /** Under the date: why no link to change it stands there. */
  noDateLeft: tied`Žádný další navržený termín nezbývá.`,
  notSaved: NOT_SAVED_MESSAGE,
  over: tied`Schůzka mezitím proběhla.`,
  refused: tied`Zkuste schůzku uložit znovu. Změny se neuložily. Při tomto pokusu nikomu nic neodešlo.`,
  /* Nothing about what was saved: an earlier save that lost its answer may have landed. */
  silent: tied`Zkuste schůzku uložit znovu později. Kalendář Google teď neodpovídá.`,
  unavailable: tied`Obraťte se na správce Schůzek. Při tomto pokusu se událost v kalendáři spolku nezměnila a nikomu nic neodešlo.`,
}

/** In place of the form once the event was deleted in the calendar: a date may be left to pick. */
export function deletedText(hasDateAhead: boolean): string {
  return hasDateAhead
    ? tied`Znovu potvrďte termín a potom schůzku upravte. V kalendáři spolku byla mezitím smazána původní událost. Změny se neuložily.`
    : tied`V kalendáři spolku byla mezitím smazána původní událost. Žádný z navržených termínů už není v budoucnu. Změny se neuložily.`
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
export function saveWaitsText(isCalendarAnswering: boolean, hasChange: boolean): string {
  let reason = isCalendarAnswering
    ? tied`Zkuste schůzku uložit znovu za 5 minut. Zatím není jasné, jestli se schůzka zrušila.`
    : tied`Zkuste schůzku uložit znovu později. Kalendář Google teď neodpovídá, takže není jasné, jestli se schůzka zrušila.`
  return hasChange ? notSavedText(reason) : reason
}
