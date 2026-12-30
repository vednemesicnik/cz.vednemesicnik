/** A cell of `spreadsheets.batchUpdate`, by what it holds and how it looks. */
export type SheetCell = {
  userEnteredFormat?: {
    numberFormat: { pattern?: string; type: 'DATE' | 'NUMBER' | 'TEXT' }
  }
  userEnteredValue?: { numberValue: number } | { stringValue: string }
}

/** The fields of a cell these functions set, for the `fields` of `updateCells`. */
export const SHEET_CELL_FIELDS = 'userEnteredValue,userEnteredFormat.numberFormat'

/** The day a sheet counts its dates from. */
const SHEET_EPOCH = Temporal.PlainDate.from('1899-12-30')

/** Always a text, whatever it begins with, so nothing a person typed is ever a formula. */
export function textCell(value: string): SheetCell {
  return {
    userEnteredFormat: { numberFormat: { type: 'TEXT' } },
    userEnteredValue: { stringValue: value },
  }
}

/** A date the sheet can sort beside the ones people type. */
export function dayCell(value: Temporal.PlainDate): SheetCell {
  return {
    userEnteredFormat: { numberFormat: { pattern: 'd. M. yyyy', type: 'DATE' } },
    userEnteredValue: { numberValue: SHEET_EPOCH.until(value, { largestUnit: 'days' }).days },
  }
}

/** An amount of money the sheet can sum, with both decimals; the sheet's locale writes it. */
export function amountCell(value: number): SheetCell {
  return {
    userEnteredFormat: { numberFormat: { pattern: '#,##0.00', type: 'NUMBER' } },
    userEnteredValue: { numberValue: value },
  }
}
