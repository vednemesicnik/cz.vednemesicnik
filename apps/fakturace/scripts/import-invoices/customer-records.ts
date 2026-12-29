import type { BillingParty } from '../../app/domain/invoice.ts'
import { readBilledParty } from './billed-party.ts'
import type { Finding } from './finding.ts'
import type { SheetRow } from './sheet-table.ts'

/** A row of `Odběratelé`. */
export type SheetCustomer = { email: string; party: BillingParty; row: number }

export type CustomerRecords = {
  customers: SheetCustomer[]
  notices: Finding[]
  problems: Finding[]
}

/** The spreadsheet matched a customer by the name alone, so one name twice is nobody for certain. */
export function readCustomerRecords(rows: readonly SheetRow[]): CustomerRecords {
  let records: CustomerRecords = { customers: [], notices: [], problems: [] }
  let names = new Set<string>()

  for (let sheetRow of rows) {
    let party = readBilledParty('Odběratelé', sheetRow, 'Název', records.notices)
    let refuse = (message: string) => {
      records.problems.push({ column: 'Název', message, row: sheetRow.row, sheet: 'Odběratelé' })
    }
    if (party.name === '') {
      refuse('it is empty.')
      continue
    }
    if (names.has(party.name)) {
      refuse('a row above has the same one.')
      continue
    }
    names.add(party.name)
    records.customers.push({ email: sheetRow.cells['E-mail'] ?? '', party, row: sheetRow.row })
  }
  return records
}
