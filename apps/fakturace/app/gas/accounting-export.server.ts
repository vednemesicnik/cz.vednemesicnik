import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import type { GasResult, SignedEndpoint } from './signed-request.server.ts'
import { postSigned } from './signed-request.server.ts'

/**
 * The accountant's spreadsheet: written from the database, never read back.
 *
 * Two implementations behind one type, the same shape the other primitives use:
 *
 * - **apps-script** — `SCRIPT__Sheets__Accounting_Export`. Holds a Sheets scope and
 *   nothing else, which is the point of it being its own deployment: this is the one
 *   artefact deliberately shared outside the app, and the secret that writes it must not
 *   also reach Drive or the mailbox.
 * - **local** — writes the same rows to a tab-separated file. For development.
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

export function createAppsScriptAccountingExport(endpoint: SignedEndpoint): AccountingExport {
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

/** What a row looks like in a file: tabs between, so nothing has to be quoted. */
function toTsv(header: readonly string[], rows: readonly (readonly string[])[]): string {
  return [header, ...rows].map((row) => row.join('\t')).join('\n')
}

type LocalState = ExportState & { year: number }

/**
 * The development stand-in. Writes `2026.tsv` and a small sidecar holding what `status`
 * has to answer.
 *
 * Tab-separated rather than comma, and deliberately not a fake spreadsheet: what is worth
 * checking locally is whether the **rows** are right, and a file a person can open in any
 * editor answers that better than an imitation of Sheets would.
 */
export function createLocalAccountingExport(
  options: { directory?: string } = {},
): AccountingExport {
  let directory = resolve(options.directory ?? './tmp/accounting')
  let remembered = new Map<string, ExportResult>()

  function sidecarPath(year: number): string {
    return join(directory, `${year}.json`)
  }

  return {
    async replace(request) {
      let previous = remembered.get(request.idempotencyKey)
      if (previous !== undefined) return { ...previous, idempotent: true, ok: true }

      let path = join(directory, `${request.year}.tsv`)
      let on = new Date().toISOString()

      mkdirSync(directory, { recursive: true })
      writeFileSync(path, toTsv(request.header, request.rows), 'utf8')

      let state: LocalState = {
        fingerprint: request.fingerprint,
        on,
        rows: request.rows.length,
        year: request.year,
      }
      writeFileSync(sidecarPath(request.year), JSON.stringify(state), 'utf8')

      let result: ExportResult = { on, rows: request.rows.length, url: `file://${path}` }
      remembered.set(request.idempotencyKey, result)

      return { ...result, ok: true }
    },

    async status(year) {
      let raw: string
      try {
        raw = readFileSync(sidecarPath(year), 'utf8')
      } catch {
        // Never written for this year — the same answer an empty tab gives.
        return { ok: true, state: null }
      }

      try {
        let state = JSON.parse(raw) as LocalState
        return {
          ok: true,
          state: { fingerprint: state.fingerprint, on: state.on, rows: state.rows },
        }
      } catch {
        // Unreadable is treated as absent, which costs one rewrite and fixes itself.
        return { ok: true, state: null }
      }
    },
  }
}
