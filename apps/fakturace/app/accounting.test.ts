import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { fingerprintRows, runAccountingExport } from './accounting.server.ts'
import { createSeedState } from './data/fixtures.server.ts'
import { createInMemoryInvoiceRepository } from './data/in-memory-invoice-repository.server.ts'
import {
  ACCOUNTING_EXPORT_HEADER,
  ACCOUNTING_EXPORT_PARSED_COLUMNS,
  accountingExportRows,
} from './domain/accounting-export.ts'
import { today } from './domain/dates.ts'
import type { AccountingExport, ExportState } from './gas/accounting-export.server.ts'

/** A stand-in that answers whatever the test needs and records what it was asked. */
function service(options: { state?: ExportState | null; statusFails?: string } = {}) {
  let written: {
    fingerprint: string
    parsedColumns: readonly string[]
    rows: readonly (readonly string[])[]
    year: number
  }[] = []

  let exporter: AccountingExport = {
    async replace(request) {
      written.push({
        fingerprint: request.fingerprint,
        parsedColumns: request.parsedColumns,
        rows: request.rows,
        year: request.year,
      })
      return {
        ok: true,
        on: '2026-08-03T01:00:00.000Z',
        rows: request.rows.length,
        url: 'https://sheet',
      }
    },
    async status() {
      if (options.statusFails !== undefined) {
        return {
          error: 'sheets_unavailable',
          message: options.statusFails,
          ok: false,
          retryable: true,
        }
      }
      return { ok: true, state: options.state ?? null }
    },
  }

  return { exporter, written }
}

function aRepository() {
  return createInMemoryInvoiceRepository(createSeedState())
}

describe('keeping the accountant’s sheet in step', () => {
  it('writes the year when the sheet has never been written', async () => {
    let { exporter, written } = service({ state: null })

    let outcome = await runAccountingExport({ exporter, repository: aRepository(), year: 2026 })

    assert.equal(outcome.kind, 'written')
    assert.equal(written.length, 1)
    assert.equal(written[0]?.year, 2026)
  })

  /*
   * Without the list the script writes every cell as text, and the accountant's dates and
   * amounts stop sorting and summing.
   */
  it('names the date and amount columns the sheet may parse', async () => {
    let { exporter, written } = service({ state: null })

    await runAccountingExport({ exporter, repository: aRepository(), year: 2026 })

    assert.deepEqual(written[0]?.parsedColumns, ACCOUNTING_EXPORT_PARSED_COLUMNS)
  })

  /*
   * The reason the fingerprint exists. An hourly schedule against a year nobody touched
   * must not rewrite the sheet under somebody who has it open — and must not spend a write
   * to discover that nothing changed.
   */
  it('writes nothing when the sheet already says exactly this', async () => {
    let repository = aRepository()
    let rows = accountingExportRows(await repository.listInvoices(2026), today())
    let fingerprint = fingerprintRows(
      ACCOUNTING_EXPORT_HEADER,
      ACCOUNTING_EXPORT_PARSED_COLUMNS,
      rows,
    )

    let { exporter, written } = service({
      state: { fingerprint, on: '2026-08-03T01:00:00.000Z', rows: rows.length },
    })

    let outcome = await runAccountingExport({ exporter, repository, year: 2026 })

    assert.equal(outcome.kind, 'current')
    assert.equal(written.length, 0)
  })

  it('rewrites when the sheet holds something else', async () => {
    let { exporter, written } = service({
      state: { fingerprint: 'z něčeho staršího', on: '2026-08-01T01:00:00.000Z', rows: 3 },
    })

    let outcome = await runAccountingExport({ exporter, repository: aRepository(), year: 2026 })

    assert.equal(outcome.kind, 'written')
    assert.equal(written.length, 1)
  })

  /* Writing blind would rewrite the sheet every hour for as long as Sheets is out. */
  it('writes nothing when the sheet cannot be asked, and says why', async () => {
    let { exporter, written } = service({ statusFails: 'Tabulka teď není dostupná.' })

    let outcome = await runAccountingExport({ exporter, repository: aRepository(), year: 2026 })

    assert.equal(outcome.kind, 'failed')
    assert.match(outcome.kind === 'failed' ? outcome.message : '', /Tabulka/)
    assert.equal(written.length, 0)
  })
})

describe('the fingerprint', () => {
  it('moves when a figure moves', () => {
    let before = fingerprintRows(['A'], [], [['20260001', '1 000']])
    let after = fingerprintRows(['A'], [], [['20260001', '2 000']])

    assert.notEqual(before, after)
  })

  /*
   * Renaming a column changes what the sheet says as surely as changing a figure does, and
   * a rename that did not trigger a rewrite would leave last release's headings over this
   * release's rows.
   */
  it('moves when a column is renamed', () => {
    assert.notEqual(
      fingerprintRows(['Částka'], [], [['1']]),
      fingerprintRows(['Suma'], [], [['1']]),
    )
  })

  /* A column moved in or out of the parsed ones turns its cells from text into dates, or back. */
  it('moves when the parsed columns change', () => {
    assert.notEqual(
      fingerprintRows(['Částka'], ['Částka'], [['1']]),
      fingerprintRows(['Částka'], [], [['1']]),
    )
  })

  it('is the same for the same rows', () => {
    assert.equal(fingerprintRows(['A'], [], [['x']]), fingerprintRows(['A'], [], [['x']]))
  })
})
