import { createHash } from 'node:crypto'

import type { ExportRequest, ExportResult } from './accounting-export.server.ts'
import type { Snapshot, StoredSnapshot } from './database-backup.server.ts'
import type { RenderedPdf } from './invoice-pdf.server.ts'
import type { Bounce } from './mail-bounces.server.ts'
import type { InvoiceMessage } from './mail-send.server.ts'
import type { GasServices } from './services.server.ts'
import { gasFailure } from './signed-request.server.ts'

/*
 * The Apps Script services of the suite and of the fake app: everything stays in memory, nothing
 * is sent and nothing reaches Drive. Each honours the idempotency key as the real one does, so
 * code written against them meets the same answers.
 */

/** One file per document: a new render replaces its bytes under the same id, as on Drive. */
export type FakeDocument = {
  bytes: Buffer
  fileId: string
}

export type FakeGasServices = GasServices & {
  /** What was filed, by its id, in the order it was first filed. */
  documents: ReadonlyMap<string, FakeDocument>
  /** The accountant's sheet as it stands, by year. */
  exported: ReadonlyMap<number, ExportRequest>
  /** Has a sent message come back as Gmail returns one to an address that does not exist. */
  returnMessage(index: number): boolean
  /** The messages that left, oldest first; a repeat leaves nothing. */
  sent: readonly InvoiceMessage[]
  /** The snapshots of the database, oldest first. */
  snapshots: readonly (Snapshot & { bytes: Buffer })[]
}

function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/** The accountant's sheet: a year is replaced whole, and `status` answers what it holds. */
function createFakeAccounting() {
  let exported = new Map<number, ExportRequest>()
  let written = new Map<number, string>()
  let remembered = new Map<string, ExportResult>()

  let accounting: GasServices['accounting'] = {
    async replace(request) {
      let previous = remembered.get(request.idempotencyKey)
      if (previous !== undefined) return { ...previous, idempotent: true, ok: true }

      let on = Temporal.Now.instant().toString()
      exported.set(request.year, request)
      written.set(request.year, on)
      let result = { on, rows: request.rows.length, url: `memory:accounting/${request.year}` }
      remembered.set(request.idempotencyKey, result)
      return { ...result, ok: true }
    },

    async status(year) {
      let request = exported.get(year)
      let on = written.get(year)
      if (request === undefined || on === undefined) return { ok: true, state: null }
      return {
        ok: true,
        state: { fingerprint: request.fingerprint, on, rows: request.rows.length },
      }
    },
  }

  return { accounting, exported }
}

function createFakeBackup() {
  let snapshots: (Snapshot & { bytes: Buffer })[] = []
  let remembered = new Map<string, StoredSnapshot>()

  let backup: GasServices['backup'] = {
    async latest() {
      let newest = snapshots.at(-1)
      if (newest === undefined) return { ok: true, snapshot: null }
      let { bytes: _bytes, ...snapshot } = newest
      return { ok: true, snapshot }
    },

    async store({ bytes: encoded, idempotencyKey, name }) {
      let previous = remembered.get(idempotencyKey)
      if (previous !== undefined) return { ...previous, idempotent: true, ok: true }

      let bytes = Buffer.from(encoded, 'base64')
      let file = {
        fileId: name,
        fileUrl: `memory:backups/${name}`,
        name,
        sizeBytes: bytes.byteLength,
      }
      snapshots.push({ ...file, bytes, on: Temporal.Now.instant().toString() })
      let result = { ...file, sha256: sha256Hex(bytes) }
      remembered.set(idempotencyKey, result)
      return { ...result, ok: true }
    },
  }

  return { backup, snapshots }
}

/**
 * The document itself in place of a PDF: HTML, named `.html`, so what is filed can be opened and
 * read. A stand-in that called it a PDF would hide a document that renders wrong.
 */
function createFakePdf(documentsUrl: string) {
  let documents = new Map<string, FakeDocument>()
  let remembered = new Map<string, RenderedPdf>()

  function fileUrl(fileId: string): string {
    return `${documentsUrl}/${encodeURIComponent(fileId)}`
  }

  let pdf: GasServices['pdf'] = {
    async fetchPdf(fileId) {
      let document = documents.get(fileId)
      if (document === undefined) return gasFailure('not_found')
      return {
        bytes: document.bytes.toString('base64'),
        contentType: 'text/html; charset=utf-8',
        fileId,
        fileUrl: fileUrl(fileId),
        name: fileId,
        ok: true,
        sha256: sha256Hex(document.bytes),
      }
    },

    async render({ fileId: filed, html, idempotencyKey, number }) {
      let previous = remembered.get(idempotencyKey)
      if (previous !== undefined) return { ...previous, idempotent: true, ok: true }

      let fileId = filed ?? `${number}.html`
      let bytes = Buffer.from(html, 'utf8')
      documents.set(fileId, { bytes, fileId })
      let result = {
        fileId,
        fileUrl: fileUrl(fileId),
        name: fileId,
        sha256: sha256Hex(bytes),
        sizeBytes: bytes.byteLength,
      }
      remembered.set(idempotencyKey, result)
      return { ...result, ok: true }
    },
  }

  return { documents, pdf }
}

function createFakeMail() {
  let sent: InvoiceMessage[] = []
  let remembered = new Set<string>()

  let mail: GasServices['mail'] = {
    async send(message) {
      if (remembered.has(message.idempotencyKey)) return { ok: true }
      remembered.add(message.idempotencyKey)
      sent.push(message)
      return { ok: true }
    },
  }

  return { mail, sent }
}

/** The mailbox the failures come back to: empty until a sent message is made to return. */
function createFakeBounces(sent: readonly InvoiceMessage[]) {
  let returned: Bounce[] = []

  let bounces: GasServices['bounces'] = {
    async bounces() {
      return { bounces: [...returned], ok: true }
    },
  }

  return {
    bounces,
    returnMessage(index: number): boolean {
      let message = sent[index]
      if (message === undefined) return false
      returned.push({
        at: Temporal.Now.instant().toString({ smallestUnit: 'millisecond' }),
        failedRecipient: message.to,
        messageId: `returned-${returned.length + 1}`,
        snippet: `Address not found. ${message.to} does not exist.`,
        subject: 'Delivery Status Notification (Failure)',
      })
      return true
    },
  }
}

/**
 * The five services in memory.
 *
 * @param documentsUrl Where a filed document can be opened, without the closing slash.
 */
export function createFakeGasServices(documentsUrl = 'memory:documents'): FakeGasServices {
  let { accounting, exported } = createFakeAccounting()
  let { backup, snapshots } = createFakeBackup()
  let { documents, pdf } = createFakePdf(documentsUrl)
  let { mail, sent } = createFakeMail()
  let { bounces, returnMessage } = createFakeBounces(sent)

  return {
    accounting,
    backup,
    bounces,
    documents,
    exported,
    mail,
    pdf,
    returnMessage,
    sent,
    snapshots,
  }
}
