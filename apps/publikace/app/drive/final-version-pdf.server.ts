import { createHash } from 'node:crypto'

import { readCappedBytes } from '@vednemesicnik/server-kit/capped-body.server.ts'

import type { Bytes } from './artwork-files.server.ts'
import { createDriveCall, describe, FILES_ENDPOINT, readJson } from './http.server.ts'
import { logDriveFailure } from './log.server.ts'

/** Drive exports no longer PDF than this, so a longer file is not the one the app stored. */
export const MAX_PDF_BYTES = 10 * 1024 * 1024

/** Longer than for a call without a content: ten megabytes over a slow line. */
const PDF_TIMEOUT_MS = 60_000

/**
 * `unusable`: the stored PDF is gone or is not the one the final version was marked with, which no
 * later try mends. `unavailable`: Drive did not give it now.
 */
export type FinalVersionPdfRead =
  | { bytes: Bytes; kind: 'read' }
  | { error: string; kind: 'unusable' }
  | { kind: 'unavailable' }

export type ReadFinalVersionPdf = (fileId: string, sha256: string) => Promise<FinalVersionPdfRead>

/**
 * Reads the PDF of a final version for the e-mail to its authors, whole in memory, and only as long
 * as `MAX_PDF_BYTES`. The clause in that e-mail names the PDF by its sha256, so bytes with another
 * one are never handed over.
 */
export function createFinalVersionPdfReader(options: {
  accessToken: string
  fetch: typeof globalThis.fetch
}): ReadFinalVersionPdf {
  let call = createDriveCall(options.accessToken, options.fetch)
  let what = 'a final version was not read'

  return async (fileId, sha256) => {
    let url = new URL(`${FILES_ENDPOINT}/${encodeURIComponent(fileId)}`)
    url.searchParams.set('alt', 'media')
    url.searchParams.set('supportsAllDrives', 'true')
    let response = await call(what, url, { signal: AbortSignal.timeout(PDF_TIMEOUT_MS) })
    if (response === null) return { kind: 'unavailable' }
    if (response.status === 404) {
      return { error: 'The PDF of the final version is not on Drive.', kind: 'unusable' }
    }
    if (!response.ok) {
      logDriveFailure(what, describe(response, await readJson(response)))
      return { kind: 'unavailable' }
    }
    let bytes: Bytes | null
    try {
      bytes = await readCappedBytes(response, MAX_PDF_BYTES)
    } catch (error) {
      logDriveFailure(what, error instanceof Error ? error.message : 'unknown error')
      return { kind: 'unavailable' }
    }
    if (bytes === null) {
      return { error: 'The PDF of the final version is longer than 10 MB.', kind: 'unusable' }
    }
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
      return { error: 'The PDF on Drive is not the one that was marked.', kind: 'unusable' }
    }
    return { bytes, kind: 'read' }
  }
}
