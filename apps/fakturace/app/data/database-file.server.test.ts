import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { migrateDatabase, openDatabase } from './database.server.ts'
import { createSeedState, type RepositoryState } from './fixtures.server.ts'
import { createInvoiceRepository } from './invoice-repository.server.ts'
import { prepareDatabase } from './seed.server.ts'
import { addTestPerson, TEST_TODAY } from './test-repository.server.ts'
import {
  AUGUST,
  AUTHOR,
  customer,
  draft,
  EDITOR,
  emptyState,
  plan,
  REFERENCE,
} from './test-data.server.ts'

/** A database file that goes away with the test. */
function temporaryFile() {
  let directory = mkdtempSync(join(tmpdir(), 'fakturace-'))
  return {
    [Symbol.dispose]() {
      rmSync(directory, { force: true, recursive: true })
    },
    path: join(directory, 'fakturace.sqlite'),
  }
}

async function start(database: Database, seed: RepositoryState | null = emptyState()) {
  await migrateDatabase(database)
  await prepareDatabase(database, seed)
  await addTestPerson(database)
  return createInvoiceRepository(database, () => TEST_TODAY)
}

/** What the server does when it starts over a file. */
function startOver(path: string, seed?: RepositoryState | null) {
  return start(openDatabase(path).database, seed)
}

describe('starting again over the same file', () => {
  it('finds the invoice, its lines and its payment', async () => {
    using file = temporaryFile()
    let first = await startOver(file.path)
    let created = await first.createDraft(draft(), EDITOR)
    let issued = await first.issueInvoice(created.id, EDITOR)
    await first.recordPayment(
      issued.id,
      { actKey: null, amount: 5000, method: 'bank', on: REFERENCE },
      AUTHOR,
    )
    let before = await first.getInvoice(issued.id)

    let after = await (await startOver(file.path)).getInvoice(issued.id)

    assert.deepEqual(after, before)
    assert.equal(after?.number, '20260001')
    assert.equal(after?.payments[0]?.amount, 5000)
  })

  /*
   * A recurrence plan is read by a background tick alone, so a restart that lost it would
   * not fail: it would quietly stop invoicing somebody.
   */
  it('finds the recurrence plan, its counters and its pause', async () => {
    using file = temporaryFile()
    let first = await startOver(file.path)
    let owner = await first.createCustomer(customer(), AUTHOR)
    let created = await first.createRecurrencePlan(
      owner.id,
      plan({ end: { count: 12, kind: 'after-count' } }),
      AUTHOR,
    )
    await first.runDueRecurrences(AUGUST)
    await first.pauseRecurrence(created.id, AUTHOR)

    let reopened = await (await startOver(file.path)).getRecurrencePlan(created.id)

    assert.equal(reopened?.issued, 1)
    assert.deepEqual(reopened?.paused?.by, AUTHOR)
    assert.deepEqual(reopened?.end, { count: 12, kind: 'after-count' })
    assert.equal(reopened?.items[0]?.unitPrice, 450000)
    // `instanceof`, not a string comparison: a date that came back as a string would
    // satisfy `toString()` against itself and then throw on the scheduler's arithmetic.
    assert.ok(reopened?.startsOn instanceof Temporal.PlainDate)
    assert.ok(reopened?.lastIssuedOn instanceof Temporal.PlainDate)
    assert.ok(reopened?.paused?.at instanceof Temporal.Instant)
  })

  it('does not seed a database that already holds data', async () => {
    using file = temporaryFile()
    await (await startOver(file.path)).createDraft(draft(), EDITOR)

    let second = await startOver(file.path, createSeedState(REFERENCE))

    assert.equal((await second.listInvoices(2026)).length, 1)
  })

  it('goes on with the number series', async () => {
    using file = temporaryFile()
    let first = await startOver(file.path)
    await first.issueInvoice((await first.createDraft(draft(), EDITOR)).id, EDITOR)

    let second = await startOver(file.path)
    let next = await second.createDraft(draft(), EDITOR)

    assert.equal((await second.issueInvoice(next.id, EDITOR)).number, '20260002')
  })

  /* Invoices can come from an import or a backup newer than the ledger's rows. */
  it('raises the ledger over the numbers the invoices hold', async () => {
    using file = temporaryFile()
    let first = await startOver(file.path)
    await first.issueInvoice((await first.createDraft(draft(), EDITOR)).id, EDITOR)

    let { database } = openDatabase(file.path)
    await database.exec(sql`DELETE FROM number_ledger`)
    let second = await start(database)
    let next = await second.createDraft(draft(), EDITOR)

    assert.equal((await second.issueInvoice(next.id, EDITOR)).number, '20260002')
  })
})

/*
 * No seed is what production passes. The settings still have to exist, and they must not be the
 * fixture's association: issuing refuses a missing IBAN or name, and a demo one would walk
 * straight past that refusal onto a real invoice.
 */
describe('starting over an empty production file', () => {
  it('has nobody as the supplier and no invoice', async () => {
    using file = temporaryFile()

    let repository = await startOver(file.path, null)
    let settings = await repository.getSettings()

    assert.deepEqual(new Set(Object.values(settings.supplier)), new Set(['']))
    assert.equal(settings.invoice.footer, '')
    assert.notEqual(settings.invoice.emailTemplate, '', 'the templates are the defaults to keep')
    assert.equal((await repository.listInvoices(REFERENCE.year)).length, 0)
  })
})
