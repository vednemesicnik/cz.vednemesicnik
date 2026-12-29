import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { GasResult, SignedEndpoint } from './signed-request.server.ts'
import { gasFailure, postSigned } from './signed-request.server.ts'

/**
 * Filing an invoice PDF, and reading one back.
 *
 * Two implementations behind one type, the same shape `AuthorizationCheck` uses:
 *
 * - **apps-script** — `SCRIPT__Drive__Invoice_Pdf`. The real one. The HTML-to-PDF
 *   converter is Google's, which is the only reason that deployment exists.
 * - **local** — writes the document to disk and hashes it. For development, where there
 *   is no converter and no Drive.
 *
 * ## What the local one deliberately does not pretend
 *
 * It writes **HTML, named `.html`**, not a PDF with the wrong bytes inside. A mock that
 * lies about its output is worse than no mock: the one thing you would want to catch
 * locally is a document that renders wrong, and a file nobody can open teaches nothing.
 * So what it gives you is the real document in a browser, and everything downstream —
 * the id, the URL, the hash — behaving exactly as it will in production.
 *
 * The hash is genuine, over the bytes actually written, so version tracking can be
 * developed and tested against it. It is simply the hash of a different rendering of the
 * same document, which is the one difference you cannot avoid without shipping a
 * converter.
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

export function createAppsScriptInvoicePdf(endpoint: SignedEndpoint): InvoicePdf {
  return {
    async fetchPdf(fileId) {
      return postSigned<FetchedPdf>(endpoint, { fileId, op: 'fetch' })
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

function sha256Hex(bytes: Buffer | string): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/**
 * The development stand-in. One file per document, replaced on every render — which is the
 * property that actually matters about the real one, and the opposite of what it was until
 * `SCRIPT__Drive__Invoice_Pdf#23`.
 *
 * A stand-in that kept a file per version would leave development quietly disagreeing with
 * production about the one thing this rewrite changed: whether the previous render's bytes
 * are still there. They are not, and a fetch of an older version's `fileId` finds the
 * current document's bytes here exactly as it would on Drive.
 *
 * `directory` defaults under `tmp/`, which is already gitignored for the session store.
 */
export function createLocalInvoicePdf(options: { directory?: string } = {}): InvoicePdf {
  let directory = resolve(options.directory ?? './tmp/invoices')
  // Honoured locally too, so development behaves the way production does. A stand-in that
  // happily writes twice where the real one would not is a stand-in that teaches the
  // wrong thing about the code being written against it.
  let remembered = new Map<string, RenderedPdf>()

  function pathFor(fileId: string): string {
    return join(directory, fileId)
  }

  return {
    async fetchPdf(fileId) {
      let bytes: Buffer
      try {
        bytes = readFileSync(pathFor(fileId))
      } catch {
        // Same answer the real one gives for a trashed file, so the calling code takes
        // the same branch in development as it will in production.
        return gasFailure('not_found')
      }

      return {
        bytes: bytes.toString('base64'),
        fileId,
        fileUrl: pathToFileURL(pathFor(fileId)).href,
        name: fileId,
        ok: true,
        sha256: sha256Hex(bytes),
      }
    },

    async render(document) {
      let previous = remembered.get(document.idempotencyKey)
      if (previous !== undefined) return { ...previous, idempotent: true, ok: true }

      /*
       * The document's one file: the id it already has, or one derived from the number for
       * a document that has none. `.html`, and named as such — see the note at the top
       * about not pretending — which is also why the id is not `document.name`: that name
       * says `.pdf`, and what is on the disk here is not one.
       */
      let fileId = document.fileId ?? `${document.number}.html`

      mkdirSync(directory, { recursive: true })
      let bytes = Buffer.from(document.html, 'utf8')
      writeFileSync(pathFor(fileId), bytes)

      let result: RenderedPdf = {
        fileId,
        fileUrl: pathToFileURL(pathFor(fileId)).href,
        // The name it actually wrote and the length of what it actually wrote — the same
        // bytes the hash covers, and `.html`, because that is what is on the disk.
        name: fileId,
        sha256: sha256Hex(bytes),
        sizeBytes: bytes.byteLength,
      }
      remembered.set(document.idempotencyKey, result)

      return { ...result, ok: true }
    },
  }
}
