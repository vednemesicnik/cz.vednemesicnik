import { createHash } from 'node:crypto'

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

/**
 * Reads the PDF of every invoice that has one, for the hash the app checks a document against
 * before it attaches it to an e-mail. Nothing is kept of the file but the hash, the size and the
 * name, and nothing on Drive changes.
 *
 * One after another, since the service runs on an Apps Script account with a limit on calls at once.
 */
export async function readFiledDocuments(
  invoices: readonly SheetInvoice[],
  pdf: Pick<InvoicePdf, 'fetchPdf'>,
): Promise<FiledDocuments> {
  let documents = new Map<string, FiledDocument>()
  let notices: Finding[] = []
  let problems: Finding[] = []

  for (let { fileId, fileUrl, number, row } of invoices) {
    if (fileId === '') continue
    let place = { column: 'ID souboru', row, sheet: 'Faktury' } as const

    let answer = await pdf.fetchPdf(fileId)
    if (!answer.ok) {
      problems.push({ ...place, message: refusalOf(answer.error) })
      continue
    }
    let bytes = Buffer.from(answer.bytes, 'base64')
    let sha256 = createHash('sha256').update(bytes).digest('hex')
    if (sha256 !== answer.sha256) {
      problems.push({ ...place, message: 'the PDF came damaged, run the import again.' })
      continue
    }
    if (!answer.name.includes(number)) {
      let message = 'the name of the file does not have the number of the invoice.'
      notices.push({ ...place, message })
    }
    documents.set(number, {
      fileId,
      fileName: answer.name,
      fileUrl: fileUrl === '' ? answer.fileUrl : fileUrl,
      sha256,
      sizeBytes: bytes.byteLength,
    })
  }
  return { documents, notices, problems }
}

function refusalOf(error: string): string {
  return error === 'not_found'
    ? 'the PDF is not on Drive, or it is in the bin.'
    : `the PDF could not be read (${error}), run the import again.`
}
