import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createFakeGasServices } from './fake-services.server.ts'

function document(overrides: { fileId?: string; html?: string; idempotencyKey?: string } = {}) {
  return {
    html: '<p>první</p>',
    idempotencyKey: 'render-1',
    name: 'faktura-20260014.pdf',
    number: '20260014',
    ...overrides,
  }
}

describe('the fake invoice PDF', () => {
  it('files the document itself and hands the same bytes back', async () => {
    let { documents, pdf } = createFakeGasServices('http://localhost/documents')

    let filed = await pdf.render(document())
    assert.ok(filed.ok)
    assert.equal(filed.name, '20260014.html')
    assert.equal(filed.fileUrl, 'http://localhost/documents/20260014.html')
    assert.equal(documents.get(filed.fileId)?.bytes.toString('utf8'), '<p>první</p>')

    let fetched = await pdf.fetchPdf(filed.fileId)
    assert.equal(fetched.ok && fetched.sha256, filed.sha256)
  })

  /* Drive keeps one file per document, so the previous render's bytes are gone. */
  it('writes the next version over the last, under the same id', async () => {
    let { documents, pdf } = createFakeGasServices()

    let first = await pdf.render(document())
    assert.ok(first.ok)
    await pdf.render(
      document({ fileId: first.fileId, html: '<p>druhá</p>', idempotencyKey: 'render-2' }),
    )

    assert.equal(documents.size, 1)
    assert.equal(documents.get(first.fileId)?.bytes.toString('utf8'), '<p>druhá</p>')
  })

  it('answers a repeat with the first result instead of writing again', async () => {
    let { documents, pdf } = createFakeGasServices()

    let first = await pdf.render(document())
    let repeat = await pdf.render(document({ html: '<p>přepsáno</p>' }))

    assert.ok(first.ok && repeat.ok)
    assert.equal(repeat.idempotent, true)
    assert.equal(repeat.sha256, first.sha256)
    assert.equal(documents.get(first.fileId)?.bytes.toString('utf8'), '<p>první</p>')
  })

  /* The answer the real one gives for a trashed file. */
  it('answers not_found for a file it never filed', async () => {
    let result = await createFakeGasServices().pdf.fetchPdf('nope.html')

    assert.equal(result.ok === false && result.error, 'not_found')
  })
})

describe('the fake mail', () => {
  it('keeps what left and sends a repeat to nobody', async () => {
    let { mail, sent } = createFakeGasServices()
    let message = {
      htmlBody: '<p>Dobrý den</p>',
      idempotencyKey: 'send-1',
      subject: 'Faktura 20260014',
      to: 'ucetni@external.test',
    }

    await mail.send(message)
    let repeat = await mail.send(message)

    assert.equal(repeat.ok && repeat.idempotent, true)
    assert.deepEqual(sent, [message])
  })
})

describe("the fake accountant's sheet", () => {
  it('replaces a year whole and answers with the fingerprint it last wrote', async () => {
    let { accounting, exported } = createFakeGasServices()
    let sheet = { header: ['A'], parsedColumns: [], year: 2026 }

    await accounting.replace({
      ...sheet,
      fingerprint: 'a',
      idempotencyKey: 'k1',
      rows: [['1'], ['2']],
    })
    await accounting.replace({ ...sheet, fingerprint: 'b', idempotencyKey: 'k2', rows: [['1']] })

    assert.deepEqual(exported.get(2026)?.rows, [['1']])
    let state = await accounting.status(2026)
    assert.equal(state.ok && state.state?.fingerprint, 'b')
    let untouched = await accounting.status(2019)
    assert.equal(untouched.ok && untouched.state, null)
  })
})

describe('the fake backup', () => {
  it('answers with the newest snapshot, and none before the first', async () => {
    let { backup, snapshots } = createFakeGasServices()

    let before = await backup.latest()
    assert.equal(before.ok && before.snapshot, null)

    let bytes = Buffer.from('SQLite format 3').toString('base64')
    let stored = await backup.store({ bytes, idempotencyKey: 'k1', name: 'billing-1.sqlite' })
    await backup.store({ bytes, idempotencyKey: 'k1', name: 'billing-1.sqlite' })

    assert.equal(stored.ok && stored.sizeBytes, 15)
    assert.equal(snapshots.length, 1)
    let latest = await backup.latest()
    assert.equal(latest.ok && latest.snapshot?.name, 'billing-1.sqlite')
  })
})
