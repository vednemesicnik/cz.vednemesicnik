import type { BillingParty } from '../../app/domain/invoice.ts'
import { isWellFormedIco, normalizeIco } from '../../app/domain/public/registry.ts'
import type { Finding, SheetName } from './finding.ts'
import type { SheetRow } from './sheet-table.ts'

const ICO_DIGITS = 8

/**
 * An IČO with the zeros at its start that the spreadsheet dropped from its older rows, where it kept
 * the number as a number. Anything but digits stays as it is.
 */
export function restoreIco(text: string): string {
  let ico = normalizeIco(text)
  return /^\d+$/.test(ico) ? ico.padStart(ICO_DIGITS, '0') : text
}

/** The customer of a row, whose columns both lists name alike but for the name itself. */
export function readBilledParty(
  sheet: SheetName,
  { cells, row }: SheetRow,
  nameColumn: string,
  notices: Finding[],
): BillingParty {
  let identificationNumber = restoreIco(cells['IČO'] ?? '')
  if (identificationNumber !== '' && !isWellFormedIco(identificationNumber)) {
    notices.push({ column: 'IČO', message: 'it does not have eight digits.', row, sheet })
  }
  return {
    city: cells['Obec'] ?? '',
    identificationNumber,
    name: cells[nameColumn] ?? '',
    street: cells['Ulice a číslo'] ?? '',
    taxNumber: cells['DIČ'] ?? '',
    zip: cells['PSČ'] ?? '',
  }
}
