import { createHash } from 'node:crypto'
import type { GoogleFailure } from '@vednemesicnik/server-kit/google/google-ask.server.ts'
import { type SheetCell, textCell } from '@vednemesicnik/server-kit/google/sheet-cells.ts'
import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'

import type { InvoiceRepository } from '../data/invoice-repository.ts'
import { ACCOUNTING_EXPORT_HEADER, accountingExportRows } from '../domain/accounting-export.ts'
import { TIMEZONE } from '../domain/dates.ts'
import type { AccountingSheet, YearRows } from '../google/accounting-sheet.server.ts'

/**
 * Keeping the accountant's sheet in step with the books.
 *
 * The sheet is a **projection**: every year that has a document is written whole, and says what the
 * database says now.
 *
 * It runs by the hour and not on every change, which would have every action of the app reach for
 * Google on the path of somebody doing something else. A run compares the fingerprint of the last
 * write with what it would write now and writes only the years that differ, so a sheet somebody has
 * open is not rewritten for nothing. A state that comes with a date rather than with an edit, _Po
 * splatnosti_, makes a year differ too: the sheet said something yesterday that is no longer true.
 */

/** How long a run waits to learn what the sheet says. */
const READ_TIME_LIMIT_MS = 30_000

const FAILURES: Record<GoogleFailure['status'], string> = {
  'no-account': 'The app’s Google account is not connected',
  /* Google's own reason is in the log, under `[accounting]`, or `[account]` without a token. */
  refused:
    'Google refused the call or gave no access token; the log says why. Check that the sheet is shared with the app’s account',
  unanswered: 'Google did not answer',
}

function failed(error: string): JobReport {
  return { error, summary: null }
}

/** Of everything a write would put on the tab, the header and the formats of the cells included. */
export function fingerprintRows(rows: readonly (readonly SheetCell[])[]): string {
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex')
}

/**
 * The job: a sheet that is not set up, or could not be read or written, is a failed run.
 *
 * @param sources.sheet `null` while the deployment names no sheet.
 */
export async function runAccounting(
  { repository, sheet }: { repository: InvoiceRepository; sheet: AccountingSheet | null },
  at: Temporal.Instant,
): Promise<JobReport | undefined> {
  if (sheet === null) return failed('ACCOUNTING_SPREADSHEET_ID is not set')

  let tabs = await sheet.tabs(AbortSignal.timeout(READ_TIME_LIMIT_MS))
  if (tabs.status !== 'ok') return failed(FAILURES[tabs.status])

  let today = at.toZonedDateTimeISO(TIMEZONE).toPlainDate()
  let header = ACCOUNTING_EXPORT_HEADER.map(textCell)
  let changed: YearRows[] = []
  for (let year of (await repository.listYears()).toSorted()) {
    let documents = accountingExportRows(await repository.listInvoices(year), today)
    let tab = tabs.value.byName.get(String(year))
    if (documents.length === 0 && tab === undefined) continue
    let rows = [header, ...documents]
    let fingerprint = fingerprintRows(rows)
    if (tab?.fingerprint !== fingerprint) changed.push({ fingerprint, rows, year })
  }
  if (changed.length === 0) return undefined

  let written = await sheet.write(changed, tabs.value)
  if (written.status !== 'ok') return failed(FAILURES[written.status])

  console.log(`Tabulka pro účetní zapsána: ${changed.map(({ year }) => year).join(', ')}.`)
  return undefined
}
