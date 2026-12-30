import { dayCell, type SheetCell, textCell } from '@vednemesicnik/server-kit/google/sheet-cells.ts'

import { dialledNumber } from '../domain/phone-number.ts'
import { registerFileUrl } from './register-files.server.ts'

/** What the members' sheet keeps of an admission. */
export type RegisterEntry = {
  address: string
  /** `2009-05-14`. */
  birthDate: string
  /** The day of the general assembly's decision. */
  decidedOn: Temporal.PlainDate
  email: string
  fileId: string
  firstName: string
  lastName: string
  /** As the applicant typed it, empty for none. The sheet gets it without spaces. */
  phone: string
}

/** The column that links the signed declaration. */
export const FILE_COLUMN = 'Podepsané prohlášení'

/**
 * The columns the app fills, and cannot write a row without. `Členství ukončeno` is not one of them:
 * only a person writes there.
 */
export const REGISTER_COLUMNS = [
  'Jméno',
  'Příjmení',
  'Datum narození',
  'Adresa',
  'E-mail',
  'Telefon',
  'Člen od',
  FILE_COLUMN,
] as const

function cellsByColumn(entry: RegisterEntry): Record<(typeof REGISTER_COLUMNS)[number], SheetCell> {
  return {
    Adresa: textCell(entry.address),
    'Člen od': dayCell(entry.decidedOn),
    'Datum narození': dayCell(Temporal.PlainDate.from(entry.birthDate)),
    'E-mail': textCell(entry.email),
    Jméno: textCell(entry.firstName),
    [FILE_COLUMN]: textCell(registerFileUrl(entry.fileId)),
    Příjmení: textCell(entry.lastName),
    Telefon: textCell(dialledNumber(entry.phone)),
  }
}

/** A row in the order of the sheet's own columns; one the app does not know stays empty. */
export function registerRow(header: readonly string[], entry: RegisterEntry): SheetCell[] {
  let cells: Record<string, SheetCell> = cellsByColumn(entry)
  return header.map((name) => cells[name] ?? {})
}
