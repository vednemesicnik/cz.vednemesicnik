import { calendarDay } from '../domain/time.ts'
import { registerFileUrl } from './register-files.server.ts'

/** What the members' sheet keeps of an admission. */
export type RegisterEntry = {
  address: string
  applicationCode: string
  /** `2009-05-14`. */
  birthDate: string
  /** The day of the general assembly's decision. */
  decidedOn: Temporal.PlainDate
  email: string
  fileId: string
  firstName: string
  /** Whether the applicant was under 18 on the day of sending. */
  isMinor: boolean
  lastName: string
  /** Empty for none. */
  phone: string
  sentAt: Temporal.Instant
}

/** A cell of `spreadsheets.batchUpdate`, by what it holds and how it looks. */
type Cell = {
  dataValidation?: { condition: { type: 'BOOLEAN' } }
  userEnteredFormat?: { numberFormat: { pattern?: string; type: 'DATE' | 'DATE_TIME' | 'TEXT' } }
  userEnteredValue?: { boolValue: true } | { numberValue: number } | { stringValue: string }
}

/** The column that every row has, by which the last one is found. */
export const SENT_COLUMN = 'Datum podání'

/** The column that links the signed declaration. */
export const FILE_COLUMN = 'Podepsané prohlášení'

/** The day a sheet counts its dates from. */
const SHEET_EPOCH = Temporal.PlainDateTime.from('1899-12-30T00:00')

/*
 * The script that wrote the sheet before the app mails a member whose row is ticked while this cell
 * is empty, so a filled one keeps it from mailing the app's.
 */
const MAILED_BY_APP = 'aplikace Žádosti (odeslání se zde neeviduje)'

function digits(value: number): string {
  return String(value).padStart(2, '0')
}

/** Always a text, whatever it begins with, so nothing an applicant typed is ever a formula. */
function text(value: string): Cell {
  return {
    userEnteredFormat: { numberFormat: { type: 'TEXT' } },
    userEnteredValue: { stringValue: value },
  }
}

function moment(value: Temporal.PlainDateTime, type: 'DATE' | 'DATE_TIME', pattern: string): Cell {
  return {
    userEnteredFormat: { numberFormat: { pattern, type } },
    userEnteredValue: {
      numberValue: SHEET_EPOCH.until(value, { largestUnit: 'hours' }).total('days'),
    },
  }
}

/** Every column the app fills, by its name in the sheet's first row. */
function cellsByColumn(entry: RegisterEntry): Record<string, Cell> {
  let sent = entry.sentAt.toZonedDateTimeISO('Europe/Prague').toPlainDateTime()
  let day = `${digits(sent.day)}.${digits(sent.month)}.${sent.year}`
  let time = `${digits(sent.hour)}:${digits(sent.minute)}:${digits(sent.second)}`
  return {
    Adresa: text(entry.address),
    'Datum narození': text(calendarDay(Temporal.PlainDate.from(entry.birthDate))),
    [SENT_COLUMN]: moment(sent.round('second'), 'DATE_TIME', 'd. M. yyyy H:mm'),
    'E-mail': text(entry.email),
    Jméno: text(entry.firstName),
    'Kód přihlášky': text(entry.applicationCode),
    'Mladší 18 let': text(entry.isMinor ? 'Ano' : 'Ne'),
    [FILE_COLUMN]: text(registerFileUrl(entry.fileId)),
    'Potvrzení odesláno': text(MAILED_BY_APP),
    Příjmení: text(entry.lastName),
    Schváleno: {
      dataValidation: { condition: { type: 'BOOLEAN' } },
      userEnteredValue: { boolValue: true },
    },
    'Schváleno dne': moment(entry.decidedOn.toPlainDateTime(), 'DATE', 'd. M. yyyy'),
    Souhlas: text(`Ano (odesláním formuláře, ${day} ${time})`),
    Telefon: text(entry.phone),
  }
}

/** The columns the app cannot write a row without. */
export const REGISTER_COLUMNS = [
  SENT_COLUMN,
  'Jméno',
  'Příjmení',
  'Datum narození',
  'Adresa',
  'E-mail',
  'Telefon',
  'Mladší 18 let',
  FILE_COLUMN,
  'Souhlas',
  'Kód přihlášky',
  'Schváleno',
  'Schváleno dne',
  'Potvrzení odesláno',
] as const

/** A row in the order of the sheet's own columns; one the app does not know stays empty. */
export function registerRow(header: readonly string[], entry: RegisterEntry): Cell[] {
  let cells = cellsByColumn(entry)
  return header.map((name) => cells[name] ?? {})
}
