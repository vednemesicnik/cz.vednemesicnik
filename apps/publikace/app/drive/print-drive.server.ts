import { createDocChanges, type DocChanges } from './doc-changes.server.ts'
import { fetchUntil } from './http.server.ts'
import { createPrintFiles, type PrintFiles } from './print-files.server.ts'
import { createPrintSheets, type PrintSheets } from './print-sheet.server.ts'

/** What one run of the print handoff has of Google. */
export type PrintDrive = { docChanges: DocChanges; files: PrintFiles; sheets: PrintSheets }

/** Drive and Sheets for one run: every call also ends when `signal` aborts, whatever time it has. */
export function createPrintDrive({
  accessToken,
  fetch,
  signal,
}: {
  accessToken: string
  fetch: typeof globalThis.fetch
  signal: AbortSignal
}): PrintDrive {
  let bounded = fetchUntil(fetch, signal)
  return {
    docChanges: createDocChanges({ accessToken, fetch: bounded }),
    files: createPrintFiles({ accessToken, fetch: bounded }),
    sheets: createPrintSheets({ accessToken, fetch: bounded }),
  }
}
