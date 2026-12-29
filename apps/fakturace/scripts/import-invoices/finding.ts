/** The lists of the spreadsheet, as it names them. */
export type SheetName = 'Faktury' | 'Nastavení' | 'Odběratelé' | 'Položky'

/**
 * Something about the spreadsheet a person should know: a problem, which refuses the import, or a
 * notice, which does not.
 *
 * It says where to look and never what stands there: the report is read on a terminal and gets
 * pasted into a message, and a cell may hold a customer.
 */
export type Finding = {
  column?: string
  message: string
  /** The row's number in the spreadsheet, its heading being row 1. */
  row?: number
  sheet: SheetName
}

/** "Faktury, row 5, Datum vystavení: it is not a day." */
export function describeFinding({ column, message, row, sheet }: Finding): string {
  let place = [sheet, row === undefined ? null : `row ${row}`, column ?? null]
  return `${place.filter((part) => part !== null).join(', ')}: ${message}`
}
