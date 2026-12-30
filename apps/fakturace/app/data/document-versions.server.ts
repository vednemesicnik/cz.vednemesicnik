import type { Database } from 'remix/data-table'

import type { DocumentVersionDraft } from '../domain/document-version.ts'
import type { Invoice, InvoiceId } from '../domain/invoice.ts'
import type { Author } from '../domain/person.ts'
import {
  applyDocumentVersion,
  applyMissingDocument,
  applyRefiledDocument,
} from './invoice-transitions.ts'
import { changeInvoice } from './invoice-writing.server.ts'

/** The PDFs filed for a document. */
export type DocumentVersionStore = {
  /**
   * Files a rendered PDF against the document as its next version, beside those before it. The
   * number is given here, in the transaction that stores the row, so two renders cannot both be
   * version 2.
   *
   * **Idempotent on `draft.id`**: storing one draft twice would invent a version that never was.
   *
   * It writes *Vytvořeno PDF — verze N* to the history without an actor: the line of the act that
   * caused the render names who did it.
   */
  recordDocumentVersion(id: InvoiceId, draft: DocumentVersionDraft, by: Author): Promise<Invoice>
  /**
   * The same for a document made with nobody at the screen, where the invoice may change while it is
   * rendered: nothing is stored once somebody edited or cancelled it, or filed its document.
   */
  recordMissingDocument(id: InvoiceId, draft: DocumentVersionDraft, by: Author): Promise<Invoice>
  /**
   * The same for a document made again because the filed one no longer matched (`8b`): a new
   * version, with the previous row and its hash left as they are, and a history entry that says why
   * the document has one more version. Idempotent on `draft.id` too.
   */
  refileDocument(id: InvoiceId, draft: DocumentVersionDraft, by: Author): Promise<Invoice>
}

export function createDocumentVersionStore(database: Database): DocumentVersionStore {
  return {
    recordDocumentVersion(id, draft, by) {
      return changeInvoice(database, id, (invoice) => applyDocumentVersion(invoice, draft, by))
    },

    recordMissingDocument(id, draft, by) {
      return changeInvoice(database, id, (invoice) => applyMissingDocument(invoice, draft, by))
    },

    refileDocument(id, draft, by) {
      return changeInvoice(database, id, (invoice) => applyRefiledDocument(invoice, draft, by))
    },
  }
}
