import { tied } from '@vednemesicnik/ui/public/typography.ts'

/* The words of deleting a task (`14d`) and of a task somebody deleted meanwhile (`13g`). */

export const DELETION_TEXT = tied`Úkol zmizí i s historií a nepůjde ho vrátit. V archivu zůstane číslo úkolu, kdo ho smazal, kdy a proč.`

export const DELETION_HINT = tied`Důvod uvidí v archivu každý, kdo vidí nástěnku. Neopisujte sem údaje, kvůli kterým úkol mažete, třeba telefonní číslo.`

export const DELETION_REASON_MISSING = tied`Napište, proč úkol mažete.`

/** What came of a deletion that did not go through, after why it did not. */
export const NOT_DELETED = tied`Úkol se nesmazal.`

/** The same over the task somebody changed first (`13g`). */
export const NOT_DELETED_CHANGED = tied`${NOT_DELETED} Na stránce vidíte aktuální stav.`

/** The toast over the board once the task is gone. */
export function deletedMessage(number: number): string {
  return tied`Úkol #${number} byl smazán.`
}

/**
 * The toast over the list a step was made from, when somebody deleted the task before it.
 *
 * @param named `#22`, or `Spolek #22` over the tasks of more boards, whose numbers repeat.
 */
export function deletedMeanwhile(named: string): string {
  return tied`Úkol ${named} byl mezitím smazán.`
}
