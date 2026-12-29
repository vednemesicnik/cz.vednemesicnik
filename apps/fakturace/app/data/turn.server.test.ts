import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { invoiceEvents, invoiceItems, invoices } from './schema.generated.ts'
import { draft, EDITOR, emptyState, ISSUED_BY, REFERENCE } from './test-data.server.ts'
import { openTestStore } from './test-repository.server.ts'

/* What holds between two acts at once, and after one that failed. */

describe('two acts at once', () => {
  it('issue two invoices under two numbers in a row', async () => {
    let { repository } = await openTestStore(emptyState())
    let first = await repository.createDraft(draft(), ISSUED_BY)
    let second = await repository.createDraft(draft(), ISSUED_BY)

    let issued = await Promise.all([
      repository.issueInvoice(first.id, EDITOR),
      repository.issueInvoice(second.id, EDITOR),
    ])

    assert.deepEqual(
      issued.map((invoice) => invoice.number),
      ['20260001', '20260002'],
    )
  })

  it('keep the corrective series apart from the invoices', async () => {
    let { repository } = await openTestStore(emptyState())
    let { id } = await repository.createDraft(draft(), ISSUED_BY)
    let invoice = await repository.issueInvoice(id, EDITOR)
    let correct = (change: number, reason: string) =>
      repository.issueCorrection(
        invoice.id,
        { actKey: null, change, dueDate: null, issueDate: REFERENCE, reason },
        EDITOR,
      )

    let corrections = await Promise.all([correct(-1000, 'Sleva'), correct(-2000, 'Další sleva')])

    assert.deepEqual(
      corrections.map((correction) => correction.number),
      ['ODD20260001', 'ODD20260002'],
    )
    assert.equal(invoice.number, '20260001')
  })

  /*
   * A save writes the invoice and then its lines again. A read beside it on the same
   * connection would see the moment between, so it waits.
   */
  it('never show an invoice half written', async () => {
    let { repository } = await openTestStore(emptyState())
    let { id } = await repository.createDraft(draft(), ISSUED_BY)
    let [line] = draft().items
    assert.ok(line)
    let longer = draft({
      items: Array.from({ length: 40 }, (_, index) => ({ ...line, position: index + 1 })),
    })

    let saving = repository.updateInvoice(id, longer, ISSUED_BY)
    let read = await Promise.all(Array.from({ length: 20 }, () => repository.getInvoice(id)))
    await saving

    for (let invoice of read) {
      assert.equal(invoice?.items.length, 40)
      assert.equal(invoice?.total, 40 * line.total)
    }
  })
})

describe('an act that fails', () => {
  /* The trigger stops the act where the number is already allocated and the invoice not stored. */
  it('gives its number back, so the series has no gap', async () => {
    let { database, repository } = await openTestStore(emptyState())
    let { id } = await repository.createDraft(draft(), ISSUED_BY)
    await database.exec(
      sql`CREATE TRIGGER refuse_issue BEFORE UPDATE ON invoices WHEN NEW.number IS NOT NULL
          BEGIN SELECT RAISE(ABORT, 'refused by the test'); END`,
    )

    await assert.rejects(() => repository.issueInvoice(id, EDITOR))
    assert.equal((await repository.getInvoice(id))?.status, 'draft')
    await database.exec(sql`DROP TRIGGER refuse_issue`)

    assert.equal((await repository.issueInvoice(id, EDITOR)).number, '20260001')
  })

  it('leaves the invoice as it was', async () => {
    let { repository } = await openTestStore(emptyState())
    let { id } = await repository.createDraft(draft(), ISSUED_BY)
    await repository.issueInvoice(id, EDITOR)
    await repository.recordSent(
      id,
      {
        isByHand: false,
        on: REFERENCE,
        to: 'ucetni@external.test',
        versionNumber: null,
        via: 'email',
      },
      ISSUED_BY,
    )
    let before = await repository.getInvoice(id)

    await assert.rejects(() => repository.updateInvoice(id, draft(), ISSUED_BY))

    assert.deepEqual(await repository.getInvoice(id), before)
  })

  /* The trigger stops the save where the settings are written and the drafts not stamped. */
  it('keeps the old settings when a draft cannot take the new ones', async () => {
    let { database, repository } = await openTestStore(emptyState())
    await repository.createDraft(draft(), ISSUED_BY)
    let before = await repository.getSettings()
    await database.exec(
      sql`CREATE TRIGGER refuse_stamp BEFORE UPDATE ON invoices
          BEGIN SELECT RAISE(ABORT, 'refused by the test'); END`,
    )

    await assert.rejects(() =>
      repository.saveSettings({
        ...before,
        supplier: { ...before.supplier, accountNumber: '987654321/0300' },
      }),
    )

    assert.deepEqual(await repository.getSettings(), before)
  })

  it('lets the next one through', async () => {
    let { repository } = await openTestStore(emptyState())

    let [failed, stored] = await Promise.allSettled([
      repository.issueInvoice('i00000000000000000000999', EDITOR),
      repository.createDraft(draft(), ISSUED_BY),
    ])

    assert.equal(failed.status, 'rejected')
    assert.equal(stored.status, 'fulfilled')
  })
})

describe('what the database holds by itself', () => {
  /* It has to hold even when what writes the row is not the code that allocates numbers. */
  it('refuses a second document with the same number', async () => {
    let { database, repository } = await openTestStore(emptyState())
    let { id } = await repository.createDraft(draft(), ISSUED_BY)
    let { number } = await repository.issueInvoice(id, EDITOR)
    let other = await repository.createDraft(draft(), ISSUED_BY)

    await assert.rejects(
      () => database.exec(sql`UPDATE invoices SET number = ${number} WHERE id = ${other.id}`),
      (error: unknown) => String((error as Error).cause).includes('UNIQUE constraint failed'),
    )
  })

  /* The panel says the history cannot be rewritten, which is a claim about the rows too. */
  it('never rewrites a line of the history', async () => {
    let { database, repository } = await openTestStore(emptyState())
    let { id } = await repository.createDraft(draft(), ISSUED_BY)
    let created = await database.findOne(invoiceEvents, { where: { invoice_id: id } })
    assert.ok(created)

    await repository.issueInvoice(id, EDITOR)
    await repository.recordSent(
      id,
      { isByHand: true, on: REFERENCE, to: '', versionNumber: null, via: 'post' },
      ISSUED_BY,
    )
    await repository.setInternalNote(id, 'Poznámka', ISSUED_BY)

    assert.deepEqual(await database.find(invoiceEvents, created.id), created)
    assert.deepEqual(
      (await repository.getInvoice(id))?.history.map((event) => event.kind),
      ['created', 'issued', 'sent', 'edited'],
    )
  })

  it('takes the lines and the history with a deleted draft', async () => {
    let { database, repository } = await openTestStore(emptyState())
    let { id } = await repository.createDraft(draft(), ISSUED_BY)

    await repository.deleteDraft(id)

    assert.equal(await database.count(invoices), 0)
    assert.equal(await database.count(invoiceEvents), 0)
    assert.equal(await database.count(invoiceItems), 0)
  })
})
