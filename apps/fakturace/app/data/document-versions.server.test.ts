import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { isRepositoryError } from './invoice-repository.ts'
import {
  draft,
  emptyRepository,
  ISSUED_BY,
  issued,
  REFERENCE,
  rendered,
} from './test-data.server.ts'

describe('document versions', () => {
  it('numbers the first PDF filed against a document as version 1', async () => {
    let { invoice, repository } = await issued()

    let stored = await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

    assert.equal(stored.versions.length, 1)
    assert.equal(stored.versions[0]?.versionNumber, 1)
    assert.equal(stored.versions[0]?.invoiceId, invoice.id)
    assert.equal(stored.versions[0]?.sha256, 'a'.repeat(64))
  })

  /* Each would bring the versions before it, and the row would double with every filing. */
  it('keeps the invoice as it stood without the versions filed before', async () => {
    let { invoice, repository } = await issued()
    let first = await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

    let second = await repository.refileDocument(
      invoice.id,
      { ...rendered(first), id: 'v2' },
      ISSUED_BY,
    )

    assert.equal(second.versions.length, 2)
    assert.deepEqual(second.versions[1]?.snapshot, { ...first, versions: [] })
    assert.deepEqual(await repository.getInvoice(invoice.id), second)
  })

  it('keeps them through a write-off and its reversal', async () => {
    let { invoice, repository } = await issued()
    await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)
    await repository.writeOff(
      invoice.id,
      { actKey: null, on: REFERENCE, reason: 'Odběratel v likvidaci' },
      ISSUED_BY,
    )

    let back = await repository.reverseWriteOff(invoice.id, ISSUED_BY)

    assert.equal(back.versions.length, 1)
    assert.equal((await repository.getInvoice(invoice.id))?.versions.length, 1)
  })

  /* The file has its own version and its own hash, so it has its own creation — without
     it the history can say *verze 2* having never said version 1 existed. */
  it('writes the file into the history, under the act that caused it', async () => {
    let { invoice, repository } = await issued()

    let stored = await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)
    let event = stored.history.at(-1)

    assert.deepEqual(
      stored.history.map((entry) => entry.kind),
      ['created', 'issued', 'documentVersioned'],
      'the consequence is written after the act, which the card — newest first — draws above it',
    )
    assert.equal(event?.versionNumber, 1)
    assert.equal(event?.detail, '')
    /* Recorded even though the card does not draw it: what changes is the rendering,
       not what the trail keeps. */
    assert.equal(event?.by, ISSUED_BY)
  })

  /* The reason this is a list and not a field: 5c promises the customer's older
   version stays downloadable after a correction is saved. */
  it('files a second render beside the first rather than over it', async () => {
    let { invoice, repository } = await issued()
    await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

    let stored = await repository.recordDocumentVersion(
      invoice.id,
      rendered(invoice, { fileId: 'drive-file-2', id: 'dv2', sha256: 'b'.repeat(64) }),
      ISSUED_BY,
    )

    assert.deepEqual(
      stored.versions.map((documentVersion) => documentVersion.versionNumber),
      [1, 2],
    )
    assert.equal(stored.versions[0]?.fileId, 'drive-file-1', 'version 1 is still there')
    assert.equal(stored.versions[1]?.fileId, 'drive-file-2')
  })

  /*
   * The retry case, and the reason the id belongs to the caller. A render that
   * succeeded but whose response was lost is repeated with the same key, so the far
   * end returns the same file — storing it again would invent a version nobody was
   * ever sent, and 5c shows version numbers to the customer.
   */
  it('recognises a repeat of the same render and files nothing further', async () => {
    let { invoice, repository } = await issued()
    let render = rendered(invoice)
    await repository.recordDocumentVersion(invoice.id, render, ISSUED_BY)

    let stored = await repository.recordDocumentVersion(invoice.id, render, ISSUED_BY)

    assert.equal(stored.versions.length, 1)
    assert.equal(stored.versions[0]?.versionNumber, 1)
  })

  /*
   * The repair for a filed document that stopped matching what was issued (`8b`).
   *
   * A **new** version, and the wrong one left standing: its hash is the only record that the
   * file on Drive stopped being ours.
   */
  it('files a repair as a new version and leaves the old hash where it is', async () => {
    let { invoice, repository } = await issued()
    await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

    let stored = await repository.refileDocument(
      invoice.id,
      rendered(invoice, { fileId: 'drive-file-2', id: 'dv2', sha256: 'b'.repeat(64) }),
      ISSUED_BY,
    )

    assert.deepEqual(
      stored.versions.map((documentVersion) => documentVersion.versionNumber),
      [1, 2],
    )
    assert.equal(
      stored.versions[0]?.sha256,
      'a'.repeat(64),
      'the hash that proves the file was tampered with was overwritten',
    )
    assert.equal(stored.versions[1]?.sha256, 'b'.repeat(64))
  })

  /* A version gained for no visible reason is a document nobody can account for. */
  it('says in the history that the document was made again', async () => {
    let { invoice, repository } = await issued()
    await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

    let stored = await repository.refileDocument(
      invoice.id,
      rendered(invoice, { fileId: 'drive-file-2', id: 'dv2' }),
      ISSUED_BY,
    )

    let entry = stored.history.at(-1)
    assert.equal(entry?.kind, 'refiled')
    assert.equal(entry?.by, ISSUED_BY)
    assert.equal(entry?.versionNumber, 2, 'the entry names a version other than the one it made')
    /* One line per version. This act names its own version, so it keeps that line
       instead of gaining a *Vytvořeno PDF* above it. */
    assert.equal(
      stored.history.filter((event) => event.versionNumber === 2).length,
      1,
      'two entries speak about the same version',
    )
  })

  /* Same retry case as above, and the history must not gain a second entry either. */
  it('recognises a repeat of the same repair and files nothing further', async () => {
    let { invoice, repository } = await issued()
    await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)
    let repair = rendered(invoice, { fileId: 'drive-file-2', id: 'dv2' })
    let once = await repository.refileDocument(invoice.id, repair, ISSUED_BY)

    let twice = await repository.refileDocument(invoice.id, repair, ISSUED_BY)

    assert.equal(twice.versions.length, 2)
    assert.equal(
      twice.history.filter((event) => event.kind === 'refiled').length,
      once.history.filter((event) => event.kind === 'refiled').length,
      'a retried repair wrote a second history entry',
    )
  })

  /* 7a puts the render inside issuing. A draft has no number, so the file could not
   be named and would describe amounts still free to change. */
  it('refuses a draft, which has no number to file a PDF under', async () => {
    let repository = await emptyRepository()
    let created = await repository.createDraft(draft(), ISSUED_BY)

    await assert.rejects(
      () => repository.recordDocumentVersion(created.id, rendered(created), ISSUED_BY),
      isRepositoryError,
    )
  })

  it('reads the snapshot back as it was rendered', async () => {
    let { invoice, repository } = await issued()
    await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

    let stored = await repository.getInvoice(invoice.id)

    assert.equal(stored?.versions[0]?.snapshot.number, invoice.number)
    assert.equal(stored?.versions[0]?.snapshot.total, invoice.total)
    assert.equal(stored?.versions[0]?.snapshot.customer.name, invoice.customer.name)
    // `instanceof`, not a string comparison: a store that serialises the snapshot
    // through JSON hands back "2026-07-28" where the type promises a PlainDate, and
    // comparing `toString()` would happily agree with itself while the caller's next
    // `.add({ days: 1 })` throws.
    assert.ok(
      stored?.versions[0]?.snapshot.issueDate instanceof Temporal.PlainDate,
      'the snapshot must come back with its dates, not strings that look like dates',
    )
  })

  it('reads back what the filed document is, not only where it is', async () => {
    let { invoice, repository } = await issued()
    await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)

    let stored = await repository.getInvoice(invoice.id)

    assert.equal(stored?.versions[0]?.fileName, 'faktura-20260001.pdf')
    assert.equal(stored?.versions[0]?.sizeBytes, 84_000)
  })

  /*
   * A render can answer without either — an older deployment, or a repeat replayed
   * from the script's cache — and the difference between "nobody wrote it down" and
   * "a file called nothing, nought bytes long" is the whole point of storing them.
   */
  it('keeps an unreported name and size absent rather than empty', async () => {
    let { invoice, repository } = await issued()
    await repository.recordDocumentVersion(
      invoice.id,
      rendered(invoice, { fileName: null, sizeBytes: null }),
      ISSUED_BY,
    )

    let stored = await repository.getInvoice(invoice.id)

    assert.equal(stored?.versions[0]?.fileName, null)
    assert.equal(stored?.versions[0]?.sizeBytes, null)
  })

  /*
   * The snapshot is the one thing on a version that must never change again, so it
   * gets the same treatment the rest of the store gets — and it is the easiest to get
   * wrong, being a whole object rather than a scalar.
   */
  it('ignores changes made to a returned snapshot', async () => {
    let { invoice, repository } = await issued()
    let stored = await repository.recordDocumentVersion(invoice.id, rendered(invoice), ISSUED_BY)
    // Read before the mutation below: `invoice` is what was handed in as the
    // snapshot, so an implementation that leaks a reference would rewrite the
    // expected value too and the assertion would pass by accident.
    let total = invoice.total

    stored.versions[0]!.snapshot.customer.name = 'Podvržený odběratel'
    stored.versions[0]!.snapshot.total = 1

    let reread = await repository.getInvoice(invoice.id)
    assert.equal(reread?.versions[0]?.snapshot.customer.name, 'Testovací odběratel')
    assert.equal(reread?.versions[0]?.snapshot.total, total)
  })
})
