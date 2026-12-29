import type { GasResult, SignedEndpoint } from './signed-request.server.ts'
import { postSigned } from './signed-request.server.ts'

/**
 * Filing an invoice PDF, and reading one back.
 *
 * `SCRIPT__Drive__Invoice_Pdf`. The HTML-to-PDF converter is Google's, which is the only reason
 * that deployment exists. The suite and the fake app file through `fake-services.server.ts`.
 */

export type RenderedPdf = {
  fileId: string
  fileUrl: string
  /**
   * True when this answer is a repeat: an earlier call with the same key filed the
   * document and nothing was rendered now. Everything else is identical to that first
   * answer, which is the whole promise — a retry converges instead of duplicating.
   */
  idempotent?: boolean
  /**
   * What the file was called, and how many bytes were filed under that name.
   *
   * Optional because nothing here validates the response: a deployment that predates them
   * answers without them, and so does an `idempotent` repeat replayed out of the script's
   * six-hour cache. A caller therefore records what it was told rather than assuming.
   */
  name?: string
  sizeBytes?: number
  /** Of the bytes actually filed — what makes "is this the file we sent?" answerable. */
  sha256: string
}

export type FetchedPdf = {
  /** base64, for handing to the mail primitive, which holds no Drive scope. */
  bytes: string
  /**
   * What the document is served as, said by the service and never read off the file's name, which
   * anybody with access to the folder can change. Only the fake app files HTML.
   */
  contentType: 'application/pdf' | 'text/html; charset=utf-8'
  fileId: string
  fileUrl: string
  name: string
  sha256: string
}

export type PdfRequest = {
  /**
   * The document's file, when it already has one — these bytes replace its.
   *
   * Drive holds one file per document (`SCRIPT__Drive__Invoice_Pdf#23`), and which file that
   * is, is ours to say: the far side looking it up by name would be rebuilding a
   * name-to-document rule over there, out of a name we decide here. Absent on a document's
   * first render, and answered with a **new** `fileId` when the old one no longer resolves —
   * so a caller records what came back rather than what it sent.
   */
  fileId?: string
  html: string
  /**
   * The same value on every attempt at one logical render.
   *
   * Not optional, and not derived from the request here: a retry after a timeout is a new
   * signature, so this is the only thing that tells the far end two attempts are one
   * render. Without it a lost response costs a duplicate document. What the key *is* —
   * the document-version id, most likely — belongs to whatever ends up calling this.
   */
  idempotencyKey: string
  /**
   * What the file is called — the same string the customer sees as the attachment.
   *
   * Ours to decide, because the kind it encodes (`faktura-` against `opravny-doklad-`) is
   * read off the invoice's series, which the script is never told. See `documentFileName`.
   */
  name: string
  /** `20260014`, or `ODD20260003`. Decides the year folder a new file lands in. */
  number: string
  /**
   * Which version of the document this is. It shapes nothing — one file per document means
   * the name no longer varies by version — and travels so the script's log can be lined up
   * with our version rows.
   */
  version?: number
}

export type InvoicePdf = {
  fetchPdf(fileId: string): Promise<GasResult<FetchedPdf>>
  render(document: PdfRequest): Promise<GasResult<RenderedPdf>>
}

export function createAppsScriptInvoicePdf(endpoint: SignedEndpoint | null): InvoicePdf {
  return {
    async fetchPdf(fileId) {
      let fetched = await postSigned<Omit<FetchedPdf, 'contentType'>>(endpoint, {
        fileId,
        op: 'fetch',
      })
      return fetched.ok ? { ...fetched, contentType: 'application/pdf' } : fetched
    },

    async render(document) {
      return postSigned<RenderedPdf>(endpoint, {
        /* Left out of the JSON when there is nothing to replace — which is exactly how the
           script reads "file this anew". */
        fileId: document.fileId,
        html: document.html,
        idempotencyKey: document.idempotencyKey,
        name: document.name,
        number: document.number,
        op: 'render',
        version: document.version ?? 1,
      })
    },
  }
}
