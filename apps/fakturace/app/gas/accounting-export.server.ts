import type { GasResult, SignedEndpoint } from './signed-request.server.ts'
import { postSigned } from './signed-request.server.ts'

/**
 * The accountant's spreadsheet: written from the database, never read back.
 *
 * `SCRIPT__Sheets__Accounting_Export` holds a Sheets scope and nothing else, which is the point of
 * it being its own deployment: this is the one artefact deliberately shared outside the app, and
 * the secret that writes it must not also reach Drive or the mailbox.
 *
 * ## Replace, never append
 *
 * A year is written whole, every time. An append-only export would need this side to
 * remember what it had already sent, and the two would drift the first time a document was
 * corrected — leaving the accountant with two rows for one invoice and no way to tell
 * which is current. Rewriting is cheap, and it makes the sheet a **projection** of the
 * database rather than a log of what the app happened to send.
 *
 * ## The fingerprint, and why the app decides
 *
 * `status` answers what the sheet currently holds. The app compares that against what it
 * would send and only writes when the two differ — so an hourly schedule costs one cheap
 * call on the many hours where nothing changed, and the sheet is never rewritten under
 * somebody who is reading it for no reason.
 *
 * The comparison is here rather than in the script for the reason bounce matching is:
 * only this side knows what the rows *mean*, and a service that decided for itself would
 * need the domain to do it.
 */

export type ExportState = {
  /** Of the rows the sheet holds, as the app computed them when it wrote them. */
  fingerprint: string
  /** RFC 3339, when the sheet was last written. */
  on: string
  rows: number
}

export type ExportRequest = {
  fingerprint: string
  header: readonly string[]
  /**
   * The same value on every attempt at one write.
   *
   * A retry carries a fresh signature, so this is the only thing that tells the far end
   * two attempts are one write. It matters less here than for the other primitives —
   * writing the same rows twice leaves the same sheet — but a caller without one is a
   * caller the service cannot recognise, and the contract is the same everywhere.
   */
  idempotencyKey: string
  /** Header names the sheet may parse into dates and numbers; every other cell stays text. */
  parsedColumns: readonly string[]
  rows: readonly (readonly string[])[]
  /** Which year's tab is being written. */
  year: number
}

export type ExportResult = {
  /** True when the answer is a repeat and nothing was written now. */
  idempotent?: boolean
  on: string
  rows: number
  /** Where the accountant looks. */
  url: string
}

export type AccountingExport = {
  replace(request: ExportRequest): Promise<GasResult<ExportResult>>
  status(year: number): Promise<GasResult<{ state: ExportState | null }>>
}

export function createAppsScriptAccountingExport(
  endpoint: SignedEndpoint | null,
): AccountingExport {
  return {
    async replace(request) {
      return postSigned<ExportResult>(endpoint, {
        fingerprint: request.fingerprint,
        header: request.header,
        idempotencyKey: request.idempotencyKey,
        op: 'export',
        parsedColumns: request.parsedColumns,
        rows: request.rows,
        year: request.year,
      })
    },

    async status(year) {
      return postSigned<{ state: ExportState | null }>(endpoint, { op: 'status', year })
    },
  }
}
