import { createHash } from 'node:crypto'

import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { repositoryError } from '../../data/invoice-repository.ts'
import type { DocumentVersionDraft } from '../../domain/document-version.ts'
import { documentFileName } from '../../domain/document-name.ts'
import { currentVersion } from '../../domain/document-version.ts'
import type { Invoice } from '../../domain/invoice.ts'
import type { Author } from '../../domain/person.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'

/**
 * Rendering an invoice and filing the result, in the order those two have to happen.
 *
 * `7a` puts this inside issuing: *"Vystavení je účetní úkon — přiřadí číslo, zamkne
 * částky, založí PDF."* So this runs on the way out of `issueInvoice`, and again on
 * every later render — a correction filing version 2 is the same three steps.
 *
 * ## The render's key
 *
 * A try whose answer never came is signed anew by the next one, so only the key tells the
 * service that both are one render. It is made of the document itself: the invoice, the version
 * and what it prints. A process that dies while it waits for the render therefore asks for the
 * same one after its restart and is answered with the file the first ask left on Drive, instead
 * of filing a second one beside it. The service remembers a key for six hours.
 *
 * The version row is written only once the hash exists, so a failed render writes nothing at
 * all. There is no half-filed document to reconcile later.
 *
 * ## Why this returns a draft instead of writing it
 *
 * Only the repository may decide a version *number* — two renders racing for number 2
 * is the same problem as two invoices racing for a document number, and it gets the
 * same answer, in the transaction that stores it. So the caller hands the draft to
 * `recordDocumentVersion`, which does the counting.
 */
export type DocumentFiling = {
  /** Whoever caused the render. */
  by: Author
  /** Issued, and therefore numbered — a draft has nothing to name a file after. */
  invoice: Invoice
  pdf: InvoicePdf
  /** Injected so this stays testable without rendering the real template. */
  renderHtml: (invoice: Invoice) => Promise<string>
}

function sha256Hex(content: Buffer | string): string {
  return createHash('sha256').update(content).digest('hex')
}

export async function fileInvoiceDocument(filing: DocumentFiling): Promise<DocumentVersionDraft> {
  let { by, invoice, pdf, renderHtml } = filing

  if (invoice.number === null) {
    // The same refusal `applyDocumentVersion` makes, made before the render rather
    // than after it — there is no point paying for a document that cannot be filed.
    throw repositoryError('Koncept nemá PDF — nejdřív ho vystavte.')
  }

  /*
   * What the repository will almost certainly assign, and only the file name depends
   * on it. A concurrent render that is recorded first would make this one off by
   * one; the row would still be right, because the number that counts is the one
   * given when it is stored. Naming the file from a guess is the cheaper mistake
   * than holding up the whole database for a call to Google.
   */
  let version = (currentVersion(invoice.versions)?.versionNumber ?? 0) + 1

  let html = await renderHtml(invoice)
  let rendered = await pdf.render({
    /*
     * Drive keeps one file per document, so a re-render replaces the current version's
     * bytes rather than filing beside them (`SCRIPT__Drive__Invoice_Pdf#23`). Undefined on
     * the first render, and the answer's `fileId` is recorded rather than this one — a file
     * that was deleted on Drive comes back as a new one.
     */
    fileId: currentVersion(invoice.versions)?.fileId,
    html,
    idempotencyKey: `document:${invoice.id}:v${version}:${sha256Hex(html)}`,
    name: documentFileName(invoice),
    number: invoice.number,
    version,
  })

  if (!rendered.ok) {
    /*
     * Loud, because the alternative is an invoice that looks finished and has no
     * document behind it. The service's own sentence is already written for the person
     * at the screen, so it is passed through rather than rewritten; what it cannot know
     * is which invoice it was about.
     */
    throw repositoryError(`PDF faktury ${invoice.number} se nepodařilo uložit. ${rendered.message}`)
  }

  return {
    createdBy: by,
    fileId: rendered.fileId,
    /*
     * Recorded when the render reports them and left null when it does not. Neither can
     * be worked out here: the name is assembled on the far side, and the bytes never pass
     * through this process at all.
     */
    fileName: rendered.name ?? null,
    fileUrl: rendered.fileUrl,
    id: newRowId(),
    sha256: rendered.sha256,
    sizeBytes: rendered.sizeBytes ?? null,
    snapshot: invoice,
  }
}

/**
 * Whether bytes fetched back from Drive are the ones that were filed.
 *
 * `DocumentVersion.sha256` is written here and, until now, never read: the field's own
 * comment says it is what makes *"is this the file we sent?"* answerable, and nothing had
 * ever asked. Filing is not the only moment that matters — a file can be replaced,
 * truncated, or trashed and restored on Drive long after it was written, and the send is
 * where that stops being harmless.
 *
 * **Hashed here rather than taken from `FetchedPdf.sha256`.** The fetched hash and the
 * stored one both come back from the same Apps Script, so comparing them checks the script
 * against itself and would agree even when the bytes we hold are wrong. What is compared is
 * the bytes this process is about to hand to the mail service.
 */
export function matchesFiledDocument(sha256: string, base64Bytes: string): boolean {
  return sha256Hex(Buffer.from(base64Bytes, 'base64')) === sha256
}
