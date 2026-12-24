import { createPrintFiles, type PrintFiles } from './print-files.server.ts'
import { createPrintSheets, type PrintSheets } from './print-sheet.server.ts'

/** What one run of the print handoff has of Google. */
export type PrintDrive = { files: PrintFiles; sheets: PrintSheets }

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
  let bounded: typeof globalThis.fetch = (input, init) => {
    let own = init?.signal
    return fetch(input, { ...init, signal: own ? AbortSignal.any([own, signal]) : signal })
  }
  return {
    files: createPrintFiles({ accessToken, fetch: bounded }),
    sheets: createPrintSheets({ accessToken, fetch: bounded }),
  }
}
