import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The words of moving a confirmed meeting to another of its dates (`14w`–`14y`), as the copywriter left them
   (thread `o7bpk8dj`). */

export const CHANGE_DATE_TEXT = {
  action: 'Změnit termín',
  /* What opens the dialog; `action` is the dialog's own title and button. */
  ask: 'Změnit termín…',
  byCalendar: tied`O změně dá pozvaným vědět Kalendář Google.`,
  cancelled: tied`Termín už nelze změnit. Schůzka je zrušená.`,
  current: tied`Dosavadní termín:`,
  done: tied`Termín je změněný.`,
  elsewhere: tied`Vyberte termín znovu. Termín schůzky se mezitím změnil a vaše změna se neodeslala.`,
  elsewhereLastDate: tied`Zkontrolujte nový termín a odešlete změnu. Termín schůzky se mezitím změnil a vaše změna se neodeslala.`,
  missing: tied`Vyberte nový termín.`,
  newDate: 'Nový termín',
  noneLeft: tied`Termín už nelze změnit. Žádný další navržený termín nezbývá.`,
  /** At one date, when somebody voted but not about it. */
  noVotes: 'Bez hlasů',
  over: tied`Termín už nelze změnit. Schůzka mezitím proběhla.`,
  pending: tied`Termín se mění…`,
  refused: tied`Zkuste termín změnit znovu. Dosavadní termín dál platí. Při tomto pokusu nikomu nic neodešlo.`,
  /* Nothing about the date that holds: an earlier change may have moved it meanwhile. */
  silent: tied`Zkuste termín změnit znovu později. Kalendář Google teď neodpovídá.`,
  unavailable: tied`Obraťte se na správce Schůzek. Při tomto pokusu se událost v kalendáři spolku nepřesunula a nikomu nic neodešlo.`,
}

/** Under _Nový termín_: how much the counts at the dates stand on (`14w`). */
export function votersText(voted: number, invited: number): string {
  return voted === 0 ? 'Nikdo nehlasoval.' : tied`Hlasovalo ${voted} z ${invited} pozvaných.`
}

/**
 * After a change that lost its answer (`14x`): the calendar was read again and either holds the
 * old date still or does not answer. `hasGuests` is false while nobody but the organiser is
 * invited, so there was nobody for Google to tell.
 */
export function changeUnknownText(isCalendarAnswering: boolean, hasGuests: boolean): string {
  if (isCalendarAnswering) {
    let stands = tied`Zkuste termín změnit znovu. V kalendáři zatím zůstává dosavadní termín.`
    return hasGuests
      ? `${stands} ${tied`Není jasné, jestli pozvaným odešla zpráva o změně.`}`
      : stands
  }
  return hasGuests
    ? tied`Zkuste termín změnit znovu později. Kalendář Google teď neodpovídá, takže není jasné, jestli se událost přesunula a zpráva o změně odešla.`
    : tied`Zkuste termín změnit znovu později. Kalendář Google teď neodpovídá, takže není jasné, jestli se událost přesunula.`
}

/** While a cancellation waits for the calendar's answer (`14x`); the page under it says more. */
export function changeWaitsText(isCalendarAnswering: boolean): string {
  return isCalendarAnswering
    ? tied`Zkuste termín změnit znovu za 5 minut. Zatím není jasné, jestli se schůzka zrušila.`
    : CHANGE_DATE_TEXT.silent
}
