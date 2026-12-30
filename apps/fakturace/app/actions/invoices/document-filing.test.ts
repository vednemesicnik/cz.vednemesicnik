import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../../data/fixtures.server.ts'
import type { DocumentVersion } from '../../domain/document-version.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { namedAuthor } from '../../domain/person.ts'
import type { InvoicePdf, PdfRequest } from '../../gas/invoice-pdf.server.ts'
import { gasFailure } from '../../gas/signed-request.server.ts'
import { fileInvoiceDocument } from './document-filing.ts'

/** An issued invoice out of the fixtures — numbered, so it can name a file. */
function anInvoice(overrides: Partial<Invoice> = {}): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return { ...issued, versions: [], ...overrides }
}

/** Records what it was asked to render, so the request can be asserted on. */
function aPdf(answer?: ReturnType<typeof gasFailure>) {
  let requests: PdfRequest[] = []

  let pdf: InvoicePdf = {
    async fetchPdf() {
      throw new Error('not used here')
    },
    async render(request) {
      requests.push(request)
      if (answer !== undefined) return answer

      return {
        fileId: 'drive-file-1',
        fileUrl: 'https://drive.example/drive-file-1',
        name: 'faktura-20260001.pdf',
        ok: true,
        sha256: 'a'.repeat(64),
        sizeBytes: 84_000,
      }
    },
  }

  return { pdf, requests }
}

async function renderHtml(): Promise<string> {
  return '<html lang="cs"></html>'
}

describe('filing an invoice document', () => {
  it('files what the converter answered with', async () => {
    let { pdf } = aPdf()
    let invoice = anInvoice()

    let draft = await fileInvoiceDocument({
      by: namedAuthor('Petr Vzorový'),
      invoice,
      pdf,
      renderHtml,
    })

    assert.equal(draft.fileId, 'drive-file-1')
    assert.equal(draft.fileUrl, 'https://drive.example/drive-file-1')
    assert.equal(draft.fileName, 'faktura-20260001.pdf')
    assert.equal(draft.sha256, 'a'.repeat(64))
    assert.equal(draft.sizeBytes, 84_000)
    assert.deepEqual(draft.createdBy, namedAuthor('Petr Vzorový'))
    assert.deepEqual(draft.snapshot, invoice, 'the document says what the invoice said')
  })

  /*
   * A deployment that predates the two fields answers without them, and so does a repeat
   * replayed from the script's cache. Null is then the only true thing to write: the name
   * is assembled on the far side and the bytes never pass through here, so there is
   * nothing to fall back on that would not be a guess.
   */
  it('records no name and no size when the converter did not report them', async () => {
    let pdf: InvoicePdf = {
      async fetchPdf() {
        throw new Error('not used here')
      },
      async render() {
        return {
          fileId: 'drive-file-1',
          fileUrl: 'https://drive.example/drive-file-1',
          ok: true,
          sha256: 'a'.repeat(64),
        }
      },
    }

    let draft = await fileInvoiceDocument({
      by: namedAuthor('Petr Vzorový'),
      invoice: anInvoice(),
      pdf,
      renderHtml,
    })

    assert.equal(draft.fileName, null)
    assert.equal(draft.sizeBytes, null)
  })

  /*
   * The answer to a render may be lost with the process that waited for it. Whoever asks next asks
   * for the same document, and only the key tells the service so.
   */
  it('asks for the same document under the same key, and for another under its own', async () => {
    let { pdf, requests } = aPdf()
    let file = (html: string) =>
      fileInvoiceDocument({
        by: namedAuthor('Petr Vzorový'),
        invoice: anInvoice(),
        pdf,
        renderHtml: async () => html,
      })

    let first = await file('<p>8 400 Kč</p>')
    let again = await file('<p>8 400 Kč</p>')
    await file('<p>9 000 Kč</p>')

    let keys = requests.map(({ idempotencyKey }) => idempotencyKey)
    assert.equal(keys[0], keys[1])
    assert.notEqual(keys[0], keys[2])
    assert.notEqual(first.id, again.id, 'each version row has an id of its own')
  })

  /*
   * `SCRIPT__Drive__Invoice_Pdf#23`: Drive keeps one file per document, so a re-render says
   * which file it is replacing — and it is the *current* version's, the only one that still
   * has bytes behind it.
   */
  it('hands the current version’s file to a re-render, and nothing to the first', async () => {
    let first = aPdf()
    await fileInvoiceDocument({
      by: namedAuthor('Eva'),
      invoice: anInvoice(),
      pdf: first.pdf,
      renderHtml,
    })

    assert.equal(first.requests[0]?.fileId, undefined, 'nothing is filed yet to replace')

    let again = aPdf()
    let filed = { fileId: 'drive-file-1', versionNumber: 1 } as DocumentVersion
    await fileInvoiceDocument({
      by: namedAuthor('Eva'),
      invoice: anInvoice({ versions: [filed] }),
      pdf: again.pdf,
      renderHtml,
    })

    assert.equal(again.requests[0]?.fileId, 'drive-file-1')
  })

  /*
   * One name for the file and for the attachment — two names for the same bytes is a trap
   * for whoever compares them later. It is ours to send because the kind it carries is read
   * off `series`, which the script is never told.
   */
  it('names the document, and names a corrective one for what it is', async () => {
    let { pdf, requests } = aPdf()
    let invoice = anInvoice()

    await fileInvoiceDocument({ by: namedAuthor('Eva'), invoice, pdf, renderHtml })
    await fileInvoiceDocument({
      by: namedAuthor('Eva'),
      invoice: { ...invoice, number: 'ODD20260003', series: 'correction' },
      pdf,
      renderHtml,
    })

    assert.equal(requests[0]?.name, `faktura-${invoice.number}.pdf`)
    assert.equal(requests[1]?.name, 'opravny-doklad-ODD20260003.pdf')
  })

  it('asks for the next version, not the one already filed', async () => {
    let { pdf, requests } = aPdf()
    let filed = { versionNumber: 1 } as DocumentVersion

    await fileInvoiceDocument({
      by: namedAuthor('Petr Vzorový'),
      invoice: anInvoice({ versions: [filed] }),
      pdf,
      renderHtml,
    })

    assert.equal(requests[0]?.version, 2)
  })

  /* A draft has no number, so nothing could name the file or find it later. */
  it('refuses a draft before paying for a render', async () => {
    let { pdf, requests } = aPdf()
    let rendered = 0

    await assert.rejects(
      fileInvoiceDocument({
        by: namedAuthor('Petr Vzorový'),
        invoice: anInvoice({ number: null }),
        pdf,
        async renderHtml() {
          rendered += 1
          return ''
        },
      }),
      /nejdřív ho vystavte/,
    )

    assert.equal(rendered, 0, 'the document was never rendered')
    assert.equal(requests.length, 0)
  })

  /*
   * The failure that must not be quiet: an invoice with no document behind it looks
   * exactly like a finished one on every screen this app has.
   */
  it('says which invoice it was when the converter refuses', async () => {
    let { pdf } = aPdf(gasFailure('drive_unavailable'))
    let invoice = anInvoice()

    await assert.rejects(
      fileInvoiceDocument({ by: namedAuthor('Petr Vzorový'), invoice, pdf, renderHtml }),
      (error: Error) => {
        assert.match(error.message, new RegExp(invoice.number ?? ''))
        assert.match(error.message, /Disk/, "the service's own sentence survives")
        return true
      },
    )
  })
})
