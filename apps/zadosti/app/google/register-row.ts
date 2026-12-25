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

/** A cell of `spreadsheets.batchUpdate`, by what it holds and how it looks. */
type Cell = {
  userEnteredFormat?: { numberFormat: { pattern?: string; type: 'DATE' | 'TEXT' } }
  userEnteredValue?: { numberValue: number } | { stringValue: string }
}

/** The column that links the signed declaration. */
export const FILE_COLUMN = 'Podepsané prohlášení'

/** The day a sheet counts its dates from. */
const SHEET_EPOCH = Temporal.PlainDate.from('1899-12-30')

/** Always a text, whatever it begins with, so nothing an applicant typed is ever a formula. */
function text(value: string): Cell {
  return {
    userEnteredFormat: { numberFormat: { type: 'TEXT' } },
    userEnteredValue: { stringValue: value },
  }
}

/** A date the sheet can sort beside the ones people type. */
function day(value: Temporal.PlainDate): Cell {
  return {
    userEnteredFormat: { numberFormat: { pattern: 'd. M. yyyy', type: 'DATE' } },
    userEnteredValue: { numberValue: SHEET_EPOCH.until(value, { largestUnit: 'days' }).days },
  }
}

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

function cellsByColumn(entry: RegisterEntry): Record<(typeof REGISTER_COLUMNS)[number], Cell> {
  return {
    Adresa: text(entry.address),
    'Člen od': day(entry.decidedOn),
    'Datum narození': day(Temporal.PlainDate.from(entry.birthDate)),
    'E-mail': text(entry.email),
    Jméno: text(entry.firstName),
    [FILE_COLUMN]: text(registerFileUrl(entry.fileId)),
    Příjmení: text(entry.lastName),
    Telefon: text(dialledNumber(entry.phone)),
  }
}

/** A row in the order of the sheet's own columns; one the app does not know stays empty. */
export function registerRow(header: readonly string[], entry: RegisterEntry): Cell[] {
  let cells: Record<string, Cell> = cellsByColumn(entry)
  return header.map((name) => cells[name] ?? {})
}
