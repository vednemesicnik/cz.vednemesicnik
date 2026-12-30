import { createHash } from 'node:crypto'
import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'

import type { InvoiceRepository } from '../data/invoice-repository.ts'
import {
  ACCOUNTING_EXPORT_HEADER,
  ACCOUNTING_EXPORT_PARSED_COLUMNS,
  accountingExportRows,
} from '../domain/accounting-export.ts'
import { TIMEZONE } from '../domain/dates.ts'
import type { AccountingExport, ExportResult } from '../gas/accounting-export.server.ts'

/**
 * Keeping the accountant's spreadsheet in step with the books.
 *
 * The export is a **projection**: the year is written whole, and what is in the sheet is
 * whatever the database says now. Nothing is ever read back — see
 * `gas/accounting-export.server.ts` for why a sheet somebody can edit would undo the
 * reason the data stopped living in one.
 *
 * ## Why an hourly run and a fingerprint, rather than writing on every change
 *
 * Writing on every change would mean every action in the app reaching for a Google service
 * — inside the request, on the path of somebody who is doing something else. The accountant
 * does not need the sheet to be current to the second; they need it to be current, and to
 * be able to trust that it is.
 *
 * So the run asks what the sheet holds, compares it with what it would send, and
 * writes only when the two differ. On the many hours where nothing changed that is one
 * cheap call and no write at all — and the sheet is never rewritten under somebody who has
 * it open for no reason.
 *
 * The fingerprint is over the rows themselves, so it moves when and only when what the
 * accountant would read moves. A state that is derived rather than stored — *Po
 * splatnosti*, which arrives with a date rather than with an edit — therefore does trigger
 * a rewrite, which is right: the sheet said something yesterday that is no longer true.
 */

export type ExportOutcome =
  /** The sheet was rewritten. */
  | { kind: 'written'; result: ExportResult }
  /** It already said exactly this. */
  | { kind: 'current' }
  /** Nothing was written, and the reason is worth saying out loud. */
  | { kind: 'failed'; message: string }

export type ExportRunOptions = {
  exporter: AccountingExport
  /** The day the sheet is written for: its year, and what is past due on it. */
  on: Temporal.PlainDate
  repository: InvoiceRepository
}

/**
 * Of the rows, of the header above them, and of the columns the sheet may parse.
 *
 * The header is in it because renaming a column changes what the sheet says as surely as
 * changing a figure does — and a rename that did not trigger a rewrite would leave the
 * accountant reading last release's headings over this release's rows. The parsed columns
 * are in it for the same reason: moving a column in or out turns its cells from dates and
 * numbers into text, or back.
 */
export function fingerprintRows(
  header: readonly string[],
  parsedColumns: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  return createHash('sha256')
    .update(JSON.stringify([header, parsedColumns, ...rows]))
    .digest('hex')
}

/** One pass: compare what the sheet holds with what it should hold, and write if they differ. */
export async function runAccountingExport(options: ExportRunOptions): Promise<ExportOutcome> {
  let { year } = options.on
  let invoices = await options.repository.listInvoices(year)
  let rows = accountingExportRows(invoices, options.on)
  let fingerprint = fingerprintRows(
    ACCOUNTING_EXPORT_HEADER,
    ACCOUNTING_EXPORT_PARSED_COLUMNS,
    rows,
  )

  let state = await options.exporter.status(year)
  if (!state.ok) return { kind: 'failed', message: state.message }
  if (state.state?.fingerprint === fingerprint) return { kind: 'current' }

  let written = await options.exporter.replace({
    fingerprint,
    header: ACCOUNTING_EXPORT_HEADER,
    /*
     * The fingerprint is the key. Every attempt at one write carries it — which is what
     * lets the transport retry — and a later write of the same rows is the same work, so
     * answering it from the cache is the right answer rather than a coincidence.
     */
    idempotencyKey: `export:${year}:${fingerprint}`,
    parsedColumns: ACCOUNTING_EXPORT_PARSED_COLUMNS,
    rows,
    year,
  })
  if (!written.ok) return { kind: 'failed', message: written.message }

  return { kind: 'written', result: written }
}

/** The job: a sheet that could not be read or written is a failed run. */
export async function runAccounting(
  { exporter, repository }: { exporter: AccountingExport; repository: InvoiceRepository },
  at: Temporal.Instant,
): Promise<JobReport | undefined> {
  let on = at.toZonedDateTimeISO(TIMEZONE).toPlainDate()
  let outcome = await runAccountingExport({ exporter, on, repository })
  if (outcome.kind === 'failed') return { error: outcome.message, summary: null }

  if (outcome.kind === 'written') {
    console.log(`Účetní přehled aktualizován: ${outcome.result.rows} dokladů.`)
  }
  return undefined
}
