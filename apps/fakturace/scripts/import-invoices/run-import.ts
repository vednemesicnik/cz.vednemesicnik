import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { writeCustomer } from '../../app/data/customers.server.ts'
import { readInvoices } from '../../app/data/invoice-rows.server.ts'
import { writeInvoice } from '../../app/data/invoice-writing.server.ts'
import { reconcileLedger } from '../../app/data/number-ledger.server.ts'
import { readInTurn, writeInTurn } from '../../app/data/turn.server.ts'
import type { Invoice } from '../../app/domain/invoice.ts'
import type { InvoicePdf } from '../../app/gas/invoice-pdf.server.ts'
import { readCustomerRecords } from './customer-records.ts'
import { type FiledDocuments, readFiledDocuments } from './filed-documents.ts'
import type { Finding } from './finding.ts'
import { type ImportPlan, planImport } from './import-plan.ts'
import { buildInvoice } from './imported-invoice.ts'
import { readInvoiceRecords } from './invoice-records.ts'
import type { IssuerNames } from './issuer-names.ts'
import { readIssuingParty } from './issuing-party.ts'
import type { Sheets } from './sheet-files.ts'
import { readStoredRecords } from './stored-records.ts'
import { areSameTotals, type InvoiceTotal, sheetTotals, storedTotals } from './totals.ts'

export type ImportRequest = {
  /** When it runs, the moment its lines of the history are written. */
  at: Temporal.PlainDateTime
  /** Called once everything fits and before the first row is written. */
  beforeWriting: () => Promise<void>
  database: Database
  isWriting: boolean
  issuerNames: IssuerNames
  /** The service that reads the PDFs, `null` to leave them unread in a dry run. */
  pdf: Pick<InvoicePdf, 'fetchPdf'> | null
  sheets: Sheets
}

export type ImportReport = {
  addedCustomers: number
  addedInvoices: number
  /** How many invoices of the spreadsheet Fakturace had before. */
  known: number
  notices: Finding[]
  /** With any of these, nothing was tried. */
  problems: Finding[]
  sheet: InvoiceTotal[]
  /** The spreadsheet's invoices as Fakturace has them afterwards, `null` when nothing was tried. */
  stored: InvoiceTotal[] | null
}

/**
 * Imports the invoices of the spreadsheet, all of them or none.
 *
 * A dry run writes and reads back the same as an import and then takes everything back, so what it
 * reports is what the import would do.
 */
export async function runImport(request: ImportRequest): Promise<ImportReport> {
  let { database, isWriting, issuerNames, pdf, sheets } = request
  if (isWriting && pdf === null) throw new Error('An import that writes has to read the PDFs.')

  let { invoices, notices, problems } = readInvoiceRecords(sheets.Faktury.rows, sheets.Položky.rows)
  let customerRecords = readCustomerRecords(sheets.Odběratelé.rows)
  let { issuer, problems: issuerProblems } = readIssuingParty(sheets.Nastavení.rows)
  let sheet = sheetTotals(invoices)

  let stored = await readInTurn(database, readStoredRecords)
  let plan = planImport({ invoices, notices, problems }, customerRecords, stored, issuerNames)

  let unreadable = Object.values(sheets).flatMap((table) => table.problems)
  /* A list that could not be read has no rows, and what the others miss in it is no news. */
  let found =
    unreadable.length > 0
      ? unreadable
      : [...problems, ...customerRecords.problems, ...issuerProblems, ...plan.problems]
  let report: ImportReport = {
    addedCustomers: plan.customers.length,
    addedInvoices: plan.invoices.length,
    known: plan.known,
    notices: [...notices, ...customerRecords.notices, ...plan.notices],
    problems: found,
    sheet,
    stored: null,
  }
  if (found.length > 0) return report

  let filed: FiledDocuments =
    pdf === null
      ? { documents: new Map(), notices: [], problems: [] }
      : await readFiledDocuments(plan.invoices, pdf)
  report.notices.push(...filed.notices)
  report.problems.push(...filed.problems)
  if (filed.problems.length > 0) return report

  let additions = plan.invoices.map((record) =>
    buildInvoice(record, {
      at: request.at,
      customerId: plan.customerIds.get(record.number) ?? null,
      document: filed.documents.get(record.number),
      issuedBy: plan.issuerNames.get(record.issuedBy)!,
      issuer,
    }),
  )

  if (isWriting && additions.length + plan.customers.length > 0) await request.beforeWriting()
  let imported = await writeAdditions(request, plan, additions, stored.numbers)
  let numbers = new Set(invoices.map(({ number }) => number))
  report.stored = storedTotals(imported.filter(({ number }) => numbers.has(number ?? '')))
  return report
}

/** Thrown to take a dry run back. */
const DRY_RUN_IS_OVER = Symbol('dry run is over')

/** @returns Every invoice with a number, read back before the transaction ends. */
async function writeAdditions(
  { database, isWriting }: ImportRequest,
  { customers, invoices: records }: ImportPlan,
  additions: readonly Invoice[],
  numbersBefore: readonly string[],
): Promise<Invoice[]> {
  let written: Invoice[] = []
  try {
    await writeInTurn(database, async (transaction) => {
      let { numbers } = await readStoredRecords(transaction)
      if (numbers.join() !== numbersBefore.join()) {
        throw new Error(
          'An invoice was issued during the import. Nothing is written, run it again.',
        )
      }
      for (let customer of customers) await writeCustomer(transaction, customer)
      for (let invoice of additions) await writeInvoice(transaction, invoice)
      await reconcileLedger(transaction)

      written = await readInvoices(transaction, sql`i.number IS NOT NULL`)
      let added = new Set(additions.map(({ id }) => id))
      let addedTotals = storedTotals(written.filter(({ id }) => added.has(id)))
      if (!areSameTotals(addedTotals, sheetTotals(records))) {
        throw new Error('The written invoices do not add up to the sheet. Nothing is written.')
      }
      if (!isWriting) throw DRY_RUN_IS_OVER
    })
  } catch (error) {
    if (error !== DRY_RUN_IS_OVER) throw error
  }
  return written
}
