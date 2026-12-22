/** The words of the import of people from the newsroom's sheet (`16j`, `16k`). */

import { tied } from '@vednemesicnik/ui/public/typography.ts'

export const IMPORT_TITLE = tied`Převod lidí z tabulky`
export const IMPORT_LEAD: readonly string[] = [
  tied`Převod přidá do soupisky nové lidi. Údaje lidí, kteří už v soupisce jsou, nezmění. Při každém převodu se podle listu Role upraví i názvy rolí na webu a jejich pořadí.`,
  tied`Nepřevádějí se telefonní čísla, poznámky, datum posledního potvrzení ani data nástupu a odchodu.`,
]
export const ERASURE_WARNING = tied`Před převodem odstraňte z tabulky údaje lidí, kteří požádali o výmaz. Jinak je převod do soupisky znovu přidá.`
export const IMPORT_INSTRUCTION = tied`V tabulce redakce otevřete list Kontakty a zvolte Soubor › Stáhnout › Hodnoty oddělené čárkami (.csv). Stejně stáhněte list Role.`

export const CHOOSE_SHEET_HINT = tied`Přetáhněte soubor sem nebo ho vyberte.`
export const CHOOSE_SHEET_LABEL = 'Vybrat soubor'
export const CHOOSE_OTHER_SHEET_LABEL = 'Vybrat jiný soubor'
export const CHOOSE_BOTH_AGAIN = 'Vyberte znovu oba soubory.'
export const IMPORT_LABEL = 'Převést lidi'
export const IMPORT_PENDING_LABEL = 'Převádí se…'

export const IMPORT_DONE_TITLE = 'Převod je hotový'
export const IMPORT_NOBODY_TITLE = 'Nikdo nový nepřibyl'
export const ADDED_COUNT_LABEL = 'Noví lidé'
export const KNOWN_COUNT_LABEL = tied`Už v soupisce`
export const RESERVATIONS_LABEL = tied`Řádky s výhradou`
export const RESERVATIONS_NOTE = tied`Čísla řádků odpovídají listu Kontakty. U převedených lidí opravte údaje v soupisce. U nepřevedených nejdřív ověřte, jestli už v soupisce jsou.`
export const NAMELESS_ROW = 'bez jména'
export const SHOW_ROSTER_LABEL = 'Zobrazit soupisku'
export const IMPORT_OTHER_LABEL = 'Převést jiné soubory'

/** `Řádek 27`: the row of the sheet on a phone, where the table's column is gone. */
export function sheetRowLabel(row: number): string {
  return tied`Řádek ${row}`
}

/** `42 kB`, `1,2 MB`: the size of a chosen file, rounded up so that no file reads as empty. */
export function formatSheetSize(bytes: number): string {
  let kilobytes = Math.ceil(bytes / 1024)
  if (kilobytes < 1024) return `${kilobytes} kB`
  return `${(Math.ceil((bytes / (1024 * 1024)) * 10) / 10).toFixed(1).replace('.', ',')} MB`
}
