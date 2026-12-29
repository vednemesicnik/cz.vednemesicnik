import { execFile } from 'node:child_process'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { text } from 'node:stream/consumers'
import { fileURLToPath } from 'node:url'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, openDatabase } from '../app/data/database.server.ts'
import { prepareDatabase } from '../app/data/seed.server.ts'
import type { SheetName } from './import-invoices/finding.ts'
import {
  createDrive,
  csvOf,
  EDITOR_ACCOUNT,
  EDITOR_NAME,
  sheetCells,
} from './import-invoices/test-sheets.ts'

const SCRIPT = fileURLToPath(new URL('./import-invoices.ts', import.meta.url))

let folder = ''
let databaseFile = ''

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'fakturace-import-'))
  databaseFile = join(folder, 'fakturace.sqlite')
  for (let [sheet, rows] of Object.entries(sheetCells())) {
    await writeFile(join(folder, `${sheet}.csv`), csvOf(sheet as SheetName, rows))
  }
})

afterEach(() => rm(folder, { recursive: true }))

/** Runs the script over the folder, with nothing of this process's environment but the path. */
function runScript(
  options: readonly string[],
  environment: Record<string, string> = {},
): Promise<{ code: number; output: string }> {
  let names = ['--issuer', `${EDITOR_ACCOUNT}=${EDITOR_NAME}`]
  let given = ['--from', folder, ...names, ...options]
  let env = { DATABASE_PATH: databaseFile, PATH: process.env['PATH'] ?? '', ...environment }
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT, ...given], { env }, (error, stdout, stderr) => {
      resolve({ code: error === null ? 0 : Number(error.code), output: stdout + stderr })
    })
  })
}

async function prepareFile(): Promise<void> {
  let { close, database } = openDatabase(databaseFile)
  await migrateDatabase(database)
  await prepareDatabase(database, null)
  await close()
}

async function countInvoices(file: string): Promise<number> {
  let { close, database } = openDatabase(file)
  let result = await database.exec(sql`SELECT count(*) AS count FROM invoices`)
  await close()
  return Number(result.rows?.[0]?.['count'])
}

/** The service that reads the PDFs, on this computer. */
async function withPdfService(run: (environment: Record<string, string>) => Promise<void>) {
  let { pdf } = createDrive()
  let server = createServer(async (request, response) => {
    let { payload } = JSON.parse(await text(request)) as { payload: string }
    let { fileId } = JSON.parse(payload) as { fileId: string }
    response.end(JSON.stringify(await pdf.fetchPdf(fileId)))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  let { port } = server.address() as AddressInfo
  try {
    await run({
      FAKTURACE_GAS_INVOICE_PDF_SECRET: 'tajemství',
      FAKTURACE_GAS_INVOICE_PDF_URL: `http://127.0.0.1:${port}/`,
    })
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

describe('the import from the command line', () => {
  it('only tries, on an empty database and without the PDFs when there are none', async () => {
    let { code, output } = await runScript([])

    assert.equal(code, 0, output)
    assert.match(output, /The PDFs are not checked/)
    assert.match(output, /Invoices: 3 new, 0 here already\. Customers: 1 new\./)
    assert.match(output, /This was a dry run, nothing is written/)
    assert.ok(!output.includes('Příklad'), 'the report names a customer')
    assert.ok(!(await readdir(folder)).includes('fakturace.sqlite'), 'a database was made')
  })

  it('refuses to write without a database or without the PDFs', async () => {
    let unread = await runScript(['--write'])
    assert.equal(unread.code, 1)
    assert.match(unread.output, /--write needs GAS_INVOICE_PDF_URL/)

    await withPdfService(async (environment) => {
      let { code, output } = await runScript(['--write'], environment)
      assert.equal(code, 1)
      assert.match(output, /There is no database at/)
    })
  })

  it('writes once, with a copy of the database from before', async () => {
    await prepareFile()
    await withPdfService(async (environment) => {
      let first = await runScript(['--write'], environment)
      assert.equal(first.code, 0, first.output)
      assert.match(first.output, /Both are the same\.\nInvoices: 3 new, .*\nWritten\./)

      let second = await runScript(['--write'], environment)
      assert.match(second.output, /Invoices: 0 new, 3 here already\. Customers: 0 new\./)
    })

    let copies = (await readdir(folder)).filter((name) => /\.before-import-\d+\.sqlite$/.test(name))
    assert.equal(copies.length, 1)
    assert.equal(await countInvoices(databaseFile), 3)
    assert.equal(await countInvoices(join(folder, copies[0]!)), 0)
  })

  it('fails with the problems it found', async () => {
    await rm(join(folder, 'Položky.csv'))
    let { code, output } = await runScript([])

    assert.equal(code, 1)
    assert.match(output, /Problems \(1\):\n {2}Položky: the folder has no Položky\.csv\./)
    assert.match(output, /Nothing is written\./)
  })
})
