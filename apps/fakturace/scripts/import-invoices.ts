import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join, parse } from 'node:path'
import { parseArgs } from 'node:util'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { inPrague } from '@vednemesicnik/server-kit/prague-time.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import {
  databasePath,
  migrateDatabase,
  type OpenDatabase,
  openDatabase,
} from '../app/data/database.server.ts'
import { prepareDatabase } from '../app/data/seed.server.ts'
import { hasSettings } from '../app/data/settings.server.ts'
import { now } from '../app/domain/dates.ts'
import { createAppsScriptInvoicePdf, type InvoicePdf } from '../app/gas/invoice-pdf.server.ts'
import { describeFinding } from './import-invoices/finding.ts'
import { readIssuerNames } from './import-invoices/issuer-names.ts'
import { type ImportReport, runImport } from './import-invoices/run-import.ts'
import { readSheetFiles } from './import-invoices/sheet-files.ts'
import { areSameTotals, describeTotals } from './import-invoices/totals.ts'

/*
 * `pnpm import:invoices --from <folder>` takes the invoices issued from the spreadsheet into the
 * app's database (`docs/architecture.md` § The import of the old invoices). It only tries, unless
 * `--write` is given.
 */

const USAGE = 'Usage: import-invoices.ts --from <folder> [--issuer "address=Name"]… [--write]'

/** A variable of the app under its own name, or as the host has it, `FAKTURACE_…`. */
function variable(name: string): string | undefined {
  return process.env[`FAKTURACE_${name}`] || process.env[name] || undefined
}

function createPdfReader(): InvoicePdf | null {
  let url = variable('GAS_INVOICE_PDF_URL')
  let secret = variable('GAS_INVOICE_PDF_SECRET')
  return url === undefined || secret === undefined
    ? null
    : createAppsScriptInvoicePdf({ secret, url })
}

/** The app's database, or an empty one in memory for a dry run without it. */
async function openTarget(path: string, isWriting: boolean): Promise<OpenDatabase> {
  if (existsSync(path)) {
    let opened = openDatabase(path)
    if (await isReady(opened.database)) return opened
    await opened.close()
    throw new Error(`${path} is not a database of this version of Fakturace. Start the app first.`)
  }
  if (isWriting) throw new Error(`There is no database at ${path}. Start the app first.`)

  console.log('There is no database, so this is tried on an empty one.')
  let opened = openDatabase(':memory:')
  await migrateDatabase(opened.database)
  await prepareDatabase(opened.database, null)
  return opened
}

async function isReady(database: Database): Promise<boolean> {
  try {
    return await hasSettings(database)
  } catch {
    return false
  }
}

/**
 * The way back: the whole database as it is, in a file beside it that only its owner can read. The
 * ending stays that of a database, which is what keeps the file out of Git and out of the image.
 */
async function keepCopy(database: Database, path: string): Promise<void> {
  let { dir, name } = parse(path)
  let clock = inPrague(now()).toString({ offset: 'never', timeZoneName: 'never' })
  let time = clock.replaceAll(/\D/g, '')
  let copy = join(dir, `${name}.before-import-${time}.sqlite`)
  await writeFile(copy, '', { flag: 'wx', mode: 0o600 })
  await oneAtATime(database, () => database.exec(sql`VACUUM INTO ${copy}`))
  console.log(`The database as it was: ${copy}`)
}

function printReport(report: ImportReport, isWriting: boolean): void {
  let { addedCustomers, addedInvoices, known, notices, problems, sheet, stored } = report
  let print = (heading: string, lines: readonly string[]) => {
    if (lines.length > 0)
      console.log(`\n${heading}\n${lines.map((line) => `  ${line}`).join('\n')}`)
  }

  let heading =
    stored === null
      ? 'The invoices without a problem, by the year of issue:'
      : 'The sheet, by the year of issue:'
  print(heading, describeTotals(sheet))
  print(`Notices (${notices.length}):`, notices.map(describeFinding))
  if (stored === null) {
    print(`Problems (${problems.length}):`, problems.map(describeFinding))
    console.log('\nNothing is written. Correct this and run the import again.')
    return
  }

  print('The same invoices in Fakturace afterwards:', describeTotals(stored))
  console.log(
    areSameTotals(sheet, stored)
      ? '\nBoth are the same.'
      : '\nThey differ: invoices imported before have changed since, here or in the sheet.',
  )
  console.log(
    `Invoices: ${addedInvoices} new, ${known} here already. Customers: ${addedCustomers} new.`,
  )
  console.log(
    isWriting ? 'Written.' : 'This was a dry run, nothing is written. Add --write to import.',
  )
}

async function run(): Promise<void> {
  let { values } = parseArgs({
    options: {
      from: { type: 'string' },
      issuer: { default: [], multiple: true, type: 'string' },
      write: { default: false, type: 'boolean' },
    },
  })
  if (values.from === undefined) throw new Error(USAGE)
  let issuerNames = readIssuerNames(values.issuer)

  let pdf = createPdfReader()
  if (pdf === null) {
    if (values.write) {
      throw new Error('--write needs GAS_INVOICE_PDF_URL and GAS_INVOICE_PDF_SECRET.')
    }
    console.log('The PDFs are not checked: GAS_INVOICE_PDF_URL or GAS_INVOICE_PDF_SECRET is empty.')
  }

  let sheets = await readSheetFiles(values.from)
  let path = databasePath({ DATABASE_PATH: variable('DATABASE_PATH') })
  let { close, database } = await openTarget(path, values.write)
  try {
    let report = await runImport({
      at: now(),
      beforeWriting: () => keepCopy(database, path),
      database,
      issuerNames,
      isWriting: values.write,
      pdf,
      sheets,
    })
    printReport(report, values.write)
    if (report.problems.length > 0) process.exitCode = 1
  } finally {
    await close()
  }
}

try {
  await run()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
