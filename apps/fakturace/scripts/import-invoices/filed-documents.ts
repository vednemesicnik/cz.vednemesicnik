import { createHash } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'

import { contentTypeFor } from '../../app/actions/invoices/document-download.ts'
import type { InvoicePdf } from '../../app/gas/invoice-pdf.server.ts'
import type { Finding } from './finding.ts'
import type { SheetInvoice } from './invoice-records.ts'

/** The PDF of an invoice as it lies on Drive. */
export type FiledDocument = {
  fileId: string
  fileName: string
  fileUrl: string
  sha256: string
  sizeBytes: number
}

export type FiledDocuments = {
  /** By the number of the invoice. */
  documents: ReadonlyMap<string, FiledDocument>
  notices: Finding[]
  problems: Finding[]
}

/** The pauses before a PDF that did not come is asked for again. */
const PAUSES_MS = [1_000, 3_000, 9_000]

/** After this many files in a row that did not come, the service is down and not one file. */
const MOST_FAILURES_IN_A_ROW = 3

/**
 * Reads the PDF of every invoice that has one, for the hash the app checks a document against
 * before it attaches it to an e-mail. Nothing is kept of the file but the hash, the size, the name
 * and the link, and nothing on Drive changes.
 *
 * One after another, since the service runs on an Apps Script account with a limit on calls at once,
 * and more than once when one does not come, since an import that lost one file would have to read
 * all of them again.
 */
export async function readFiledDocuments(
  invoices: readonly SheetInvoice[],
  pdf: Pick<InvoicePdf, 'fetchPdf'>,
  pausesMs: readonly number[] = PAUSES_MS,
): Promise<FiledDocuments> {
  let documents = new Map<string, FiledDocument>()
  let notices: Finding[] = []
  let problems: Finding[] = []
  let failuresInARow = 0

  for (let { fileId, number, row } of invoices) {
    if (fileId === '') continue
    let place = { column: 'ID souboru', row, sheet: 'Faktury' } as const

    let answer = await fetchPatiently(pdf, fileId, pausesMs)
    if (!answer.ok) {
      problems.push({ ...place, message: refusalOf(answer.error) })
      failuresInARow = answer.error === 'not_found' ? 0 : failuresInARow + 1
      let isRefused = !answer.retryable && answer.error !== 'not_found'
      if (isRefused || failuresInARow === MOST_FAILURES_IN_A_ROW) {
        problems.push({
          message: 'the service of the PDFs fails, the rest is unread.',
          sheet: 'Faktury',
        })
        break
      }
      continue
    }
    failuresInARow = 0

    let bytes = Buffer.from(answer.bytes, 'base64')
    let sha256 = createHash('sha256').update(bytes).digest('hex')
    if (sha256 !== answer.sha256) {
      problems.push({ ...place, message: 'the PDF came damaged, run the import again.' })
      continue
    }
    if (!bytes.subarray(0, 5).equals(PDF_MARK) || isServedAsPage(answer.name)) {
      problems.push({ ...place, message: 'the file is not a PDF.' })
      continue
    }
    if (!answer.name.includes(number)) {
      let message = 'the name of the file does not have the number of the invoice.'
      notices.push({ ...place, message })
    }
    documents.set(number, {
      fileId,
      fileName: answer.name,
      fileUrl: answer.fileUrl,
      sha256,
      sizeBytes: bytes.byteLength,
    })
  }
  return { documents, notices, problems }
}

/** The app hands a document out by the ending of its name, and a page would run in the browser. */
function isServedAsPage(name: string): boolean {
  return contentTypeFor(name).startsWith('text/html')
}

/** What every PDF begins with. */
const PDF_MARK = Buffer.from('%PDF-')

async function fetchPatiently(
  pdf: Pick<InvoicePdf, 'fetchPdf'>,
  fileId: string,
  pausesMs: readonly number[],
): ReturnType<InvoicePdf['fetchPdf']> {
  let answer = await pdf.fetchPdf(fileId)
  for (let pause of pausesMs) {
    if (answer.ok || !answer.retryable) break
    await setTimeout(pause)
    answer = await pdf.fetchPdf(fileId)
  }
  return answer
}

function refusalOf(error: string): string {
  return error === 'not_found'
    ? 'the PDF is not on Drive, or it is in the bin.'
    : `the PDF could not be read (${error}), run the import again.`
}
