import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'remix/test'

import type { Actor } from '../domain/account.ts'
import { now } from '../domain/dates.ts'
import { createNumberLedger } from '../domain/invoice-number.ts'
import { createSeedSettings, createSeedState, type RepositoryState } from './fixtures.server.ts'
import { describeInvoiceRepositoryContract } from './invoice-repository-contract.ts'
import { MIGRATIONS_DIRECTORY } from './migrations.server.ts'
import {
  createSqliteInvoiceRepository,
  openInvoiceDatabase,
} from './sqlite-invoice-repository.server.ts'

const REFERENCE = Temporal.PlainDate.from('2026-07-28')
const ISSUED_BY = 'Testovací editor'
const EDITOR: Actor = { displayName: ISSUED_BY, id: 'a1' }

/**
 * The contract, against a database that lives for the length of one test.
 *
 * `:memory:` rather than a temporary file: the point of the contract run is the
 * behaviour, and a real file would only add I/O and cleanup to every one of two
 * hundred cases. Durability gets its own tests below, where it is the subject.
 */
describeInvoiceRepositoryContract(
  'SQLite repository',
  (initial) => createSqliteInvoiceRepository(openInvoiceDatabase(':memory:'), initial),
  { describe, it },
)

function emptyState(): RepositoryState {
  return {
    customers: [],
    invoices: [],
    ledger: createNumberLedger(),
    recurrences: [],
    settings: createSeedSettings(),
  }
}

function memoryRepository(initial: RepositoryState = emptyState()) {
  return createSqliteInvoiceRepository(openInvoiceDatabase(':memory:'), initial)
}

function draft() {
  return {
    customer: {
      city: 'Praha 1',
      identificationNumber: '',
      name: 'Testovací odběratel',
      street: '',
      taxNumber: '',
      zip: '',
    },
    customerId: null,
    deliveryEmail: '',
    dueDate: REFERENCE.add({ days: 14 }),
    issueDate: REFERENCE,
    items: [
      {
        description: 'Položka',
        position: 1,
        quantity: 2,
        total: 20000,
        unit: 'ks',
        unitPrice: 10000,
      },
    ],
    note: '',
    orderNumber: '',
    delivery: 'email' as const,
    payment: 'bank' as const,
    rounding: 'none' as const,
  }
}

/** A directory that goes away with the test, for the cases that need a real file. */
function temporaryFile() {
  let directory = mkdtempSync(join(tmpdir(), 'billing-'))
  return {
    [Symbol.dispose]() {
      rmSync(directory, { force: true, recursive: true })
    },
    path: join(directory, 'fakturace.sqlite'),
  }
}

/*
 * The whole reason this implementation exists: from here on the app stops forgetting
 * on restart. Everything else it does is also true of the in-memory store.
 */
describe('SQLite storage survives a restart', () => {
  it('still has the invoice after the database is closed and reopened', async () => {
    using file = temporaryFile()

    let first = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    let created = await first.createDraft(draft(), ISSUED_BY)
    let issued = await first.issueInvoice(created.id, EDITOR)
    await first.recordPayment(
      issued.id,
      { actKey: null, amount: 5000, method: 'bank', on: REFERENCE },
      ISSUED_BY,
    )

    // A second repository over the same file, as a restart would build.
    let second = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    let reopened = await second.getInvoice(issued.id)

    assert.equal(reopened?.number, '20260001')
    assert.equal(reopened?.status, 'issued')
    assert.equal(reopened?.total, 20000)
    assert.deepEqual(
      reopened?.items.map((item) => item.description),
      ['Položka'],
    )
    assert.equal(reopened?.payments.length, 1)
    assert.equal(reopened?.payments[0]?.amount, 5000)
  })

  /*
   * A recurrence plan is the one record in this app that is *only* ever read by a
   * background tick, so a restart that lost it would not fail — it would quietly stop
   * invoicing somebody, which is exactly the failure the design's pause note is about.
   */
  it('still has the recurrence plan, its counters and its pause, after a reopen', async () => {
    using file = temporaryFile()

    let first = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    let customer = await first.createCustomer(
      {
        ccEmail: '',
        city: 'Praha 4',
        contactName: '',
        delivery: 'email',
        dueDays: null,
        email: 'hospodarka@skola11.external.test',
        founder: '',
        identificationNumber: '10000006',
        name: 'ZŠ Příklad 11',
        note: '',
        payment: 'bank',
        phone: '',
        rounding: 'none' as const,
        street: 'Příkladná 12',
        taxNumber: '',
        zip: '000 06',
      },
      ISSUED_BY,
    )
    let created = await first.createRecurrencePlan(customer.id, {
      end: { count: 12, kind: 'after-count' },
      items: [
        {
          description: 'Vedení kroužku školních médií — {mesic}',
          position: 1,
          quantity: 1,
          unit: 'ks',
          unitPrice: 450000,
        },
      ],
      name: 'Vedení kroužku školních médií',
      orderNumber: '',
      outcome: 'issued',
      period: 'monthly',
      startsOn: Temporal.PlainDate.from('2026-08-01'),
    })
    await first.runDueRecurrences(Temporal.PlainDate.from('2026-08-01'))
    await first.pauseRecurrence(created.id, ISSUED_BY)

    let second = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    let reopened = await second.getRecurrencePlan(created.id)

    assert.equal(reopened?.issued, 1)
    assert.equal(reopened?.paused?.by, ISSUED_BY)
    assert.deepEqual(reopened?.end, { count: 12, kind: 'after-count' })
    assert.equal(reopened?.items[0]?.unitPrice, 450000)
    // `instanceof`, not a string comparison: a date that came back as a string would
    // satisfy `toString()` against itself and then throw on the scheduler's arithmetic.
    assert.ok(reopened?.startsOn instanceof Temporal.PlainDate)
    assert.ok(reopened?.lastIssuedOn instanceof Temporal.PlainDate)
    assert.ok(reopened?.paused?.at instanceof Temporal.PlainDateTime)
  })

  /*
   * The fixture writes its rules under ids it chose itself. If the counter is not moved
   * past them, the first rule written in the app is minted `r1` and silently replaces the
   * fixture's — which is a plan belonging to a different customer.
   */
  it('mints rule ids past the ones the fixture brought with it', async () => {
    using file = temporaryFile()

    let seed = createSeedState(REFERENCE)
    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), seed)

    let owner = seed.recurrences[0]
    assert.ok(owner !== undefined)

    let created = await repository.createRecurrencePlan(seed.customers[0]?.id ?? '', {
      end: { kind: 'when-switched-off' },
      items: [{ description: 'Nájem', position: 1, quantity: 1, unit: 'ks', unitPrice: 100000 }],
      name: 'Nové pravidlo',
      orderNumber: '',
      outcome: 'issued',
      period: 'monthly',
      startsOn: REFERENCE,
    })

    assert.notEqual(created.id, owner.id)
    assert.equal((await repository.getRecurrencePlan(owner.id))?.name, owner.name)
    assert.equal((await repository.listRecurrencePlans()).length, seed.recurrences.length + 1)
  })

  it('does not re-seed a database that already holds data', async () => {
    using file = temporaryFile()

    let first = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    await first.createDraft(draft(), ISSUED_BY)

    // The seed offered here is the full fixture set, and must be ignored outright.
    let second = createSqliteInvoiceRepository(
      openInvoiceDatabase(file.path),
      createSeedState(REFERENCE),
    )

    assert.equal((await second.listInvoices(2026)).length, 1)
  })

  /*
   * No seed is what production passes. The settings row still has to exist, and it must not
   * be the fixture's association: issuing refuses a missing IBAN or name, and a demo one
   * would walk straight past that refusal onto a real invoice.
   */
  it('starts a production file with nobody as the supplier', async () => {
    using file = temporaryFile()

    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), null)
    let settings = await repository.getSettings()

    assert.deepEqual(
      Object.values(settings.supplier),
      Object.values(settings.supplier).map(() => ''),
    )
    assert.equal(settings.invoice.footer, '')
    assert.notEqual(settings.invoice.emailTemplate, '', 'the templates are the defaults to keep')
    assert.equal((await repository.listInvoices(REFERENCE.year)).length, 0)
  })

  /* A number that has been spent must never come back, restart or no restart. */
  it('carries the number ledger across, so the sequence never repeats', async () => {
    using file = temporaryFile()

    let first = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    let created = await first.createDraft(draft(), ISSUED_BY)
    await first.issueInvoice(created.id, EDITOR)

    let second = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    let next = await second.createDraft(draft(), ISSUED_BY)

    assert.equal((await second.issueInvoice(next.id, EDITOR)).number, '20260002')
  })

  /*
   * The high-water mark is rebuilt from the data on open, which is what makes a file
   * restored from a Drive snapshot safe to keep issuing against even if the ledger
   * rows in it were somehow older than the invoices.
   */
  it('rebuilds the ledger from the numbers actually present', async () => {
    using file = temporaryFile()

    let first = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    let created = await first.createDraft(draft(), ISSUED_BY)
    await first.issueInvoice(created.id, EDITOR)

    // Wind the ledger back, as a stale or hand-edited row would look.
    let database = openInvoiceDatabase(file.path)
    database.exec('DELETE FROM number_ledger')

    let second = createSqliteInvoiceRepository(database, emptyState())
    let next = await second.createDraft(draft(), ISSUED_BY)

    assert.equal((await second.issueInvoice(next.id, EDITOR)).number, '20260002')
  })
})

describe('the database enforces what the in-memory store could only promise', () => {
  it('refuses a second document with the same number', async () => {
    let database = openInvoiceDatabase(':memory:')
    let repository = createSqliteInvoiceRepository(database, emptyState())

    let created = await repository.createDraft(draft(), ISSUED_BY)
    let issued = await repository.issueInvoice(created.id, EDITOR)
    let other = await repository.createDraft(draft(), ISSUED_BY)

    // Reaching past the repository on purpose: the constraint has to hold even when
    // the code that allocates numbers is not the thing writing the row.
    assert.throws(
      () =>
        database
          .prepare('UPDATE invoices SET number = ? WHERE id = ?')
          .run(issued.number, other.id),
      /UNIQUE/,
    )
  })

  /* Two issues that overlap must spend two numbers, never the same one twice. */
  it('serialises overlapping issues', async () => {
    let repository = memoryRepository()

    let drafts = await Promise.all([
      repository.createDraft(draft(), ISSUED_BY),
      repository.createDraft(draft(), ISSUED_BY),
      repository.createDraft(draft(), ISSUED_BY),
    ])

    let issued = await Promise.all(
      drafts.map((created) => repository.issueInvoice(created.id, EDITOR)),
    )
    let numbers = issued.map((invoice) => invoice.number)

    assert.equal(new Set(numbers).size, 3)
    assert.deepEqual(numbers.toSorted(), ['20260001', '20260002', '20260003'])
  })

  /* The corrective series runs independently, and has to race independently too. */
  it('keeps the two series apart under overlapping allocation', async () => {
    let repository = memoryRepository()
    let created = await repository.createDraft(draft(), ISSUED_BY)
    let invoice = await repository.issueInvoice(created.id, EDITOR)

    let corrections = await Promise.all([
      repository.issueCorrection(
        invoice.id,
        { actKey: null, change: -1000, dueDate: null, issueDate: REFERENCE, reason: 'Sleva' },
        EDITOR,
      ),
      repository.issueCorrection(
        invoice.id,
        { actKey: null, change: -2000, dueDate: null, issueDate: REFERENCE, reason: 'Další sleva' },
        EDITOR,
      ),
    ])

    assert.deepEqual(corrections.map((correction) => correction.number).toSorted(), [
      'ODD20260001',
      'ODD20260002',
    ])
    assert.equal(invoice.number, '20260001', 'the invoice run is untouched')
  })

  /*
   * A failed write must leave nothing behind. Without the transaction the invoice
   * row would already be in the file when the items failed, and the document would
   * come back from the next read with no lines on it.
   */
  it('rolls back a transition that throws, leaving the record as it was', async () => {
    let repository = memoryRepository()
    let created = await repository.createDraft(draft(), ISSUED_BY)
    let invoice = await repository.issueInvoice(created.id, EDITOR)

    await repository.recordSent(
      invoice.id,
      {
        isByHand: false,
        on: REFERENCE,
        to: 'ucetni@external.test',
        versionNumber: null,
        via: 'email',
      },
      ISSUED_BY,
    )
    await assert.rejects(() => repository.updateInvoice(invoice.id, draft(), ISSUED_BY))

    let stored = await repository.getInvoice(invoice.id)
    assert.equal(stored?.status, 'sent')
    assert.equal(stored?.items.length, 1)
  })
})

describe('the frozen issuing party in the file', () => {
  /*
   * The table is content-addressed, so an afternoon of invoices written by one person
   * under one set of settings is one row. Storing a party per document would grow with
   * the ledger for no reader's benefit.
   */
  it('stores one row for however many invoices carry the same party', async () => {
    let database = openInvoiceDatabase(':memory:')
    let repository = createSqliteInvoiceRepository(database, emptyState())

    let account = await repository.upsertGoogleAccount(
      { displayName: 'Hana Vzorová', email: 'hana@vednemesicnik.test', providerId: 'google-hana' },
      now(),
    )
    await repository.saveAccountSignature(account.id, {
      fileName: 'podpis.png',
      key: 'a'.repeat(64),
    })

    for (let index = 0; index < 5; index += 1)
      await repository.createDraft(draft(), account.displayName)

    let rows = database.prepare('SELECT COUNT(*) AS count FROM issuing_parties').get()
    assert.equal(rows?.['count'], 1)
  })

  it('keeps the old row when the settings move, so old documents still print it', async () => {
    let database = openInvoiceDatabase(':memory:')
    let repository = createSqliteInvoiceRepository(database, emptyState())

    let before = await repository.createDraft(draft(), ISSUED_BY)
    let settings = await repository.getSettings()
    await repository.saveSettings({
      ...settings,
      supplier: { ...settings.supplier, street: 'Nová 1' },
    })
    let after = await repository.createDraft(draft(), ISSUED_BY)

    assert.equal((await repository.getInvoice(before.id))?.issuer.supplier.street, 'Ukázková 1')
    assert.equal((await repository.getInvoice(after.id))?.issuer.supplier.street, 'Nová 1')
    assert.equal(
      database.prepare('SELECT COUNT(*) AS count FROM issuing_parties').get()?.['count'],
      2,
    )
  })
})

/*
 * The panel says the history cannot be rewritten. That is a claim about the file,
 * not only about the code that writes it, so it is worth checking as one.
 */
describe('the document history is append-only in the file', () => {
  it('never rewrites a row that is already there', async () => {
    let database = openInvoiceDatabase(':memory:')
    let repository = createSqliteInvoiceRepository(database, emptyState())

    let created = await repository.createDraft(draft(), ISSUED_BY)
    let first = database
      .prepare('SELECT at, by, detail, kind FROM invoice_events WHERE invoice_id = ? AND seq = 0')
      .get(created.id)

    let issued = await repository.issueInvoice(created.id, EDITOR)
    await repository.recordSent(
      issued.id,
      { isByHand: true, on: REFERENCE, to: '', versionNumber: null, via: 'post' },
      ISSUED_BY,
    )
    await repository.setInternalNote(issued.id, 'Poznámka', ISSUED_BY)

    assert.deepEqual(
      database
        .prepare('SELECT at, by, detail, kind FROM invoice_events WHERE invoice_id = ? AND seq = 0')
        .get(created.id),
      first,
      'the creation entry is untouched',
    )

    let stored = await repository.getInvoice(issued.id)
    assert.deepEqual(
      stored?.history.map((event) => event.kind),
      ['created', 'issued', 'sent', 'edited'],
    )
  })

  it('takes the history with the draft when one is discarded', async () => {
    let database = openInvoiceDatabase(':memory:')
    let repository = createSqliteInvoiceRepository(database, emptyState())

    let created = await repository.createDraft(draft(), ISSUED_BY)
    await repository.deleteDraft(created.id)

    // `ON DELETE CASCADE`, which only works because `foreign_keys` is on.
    assert.equal(
      database.prepare('SELECT COUNT(*) AS count FROM invoice_events').get()?.['count'],
      0,
    )
    assert.equal(
      database.prepare('SELECT COUNT(*) AS count FROM invoice_items').get()?.['count'],
      0,
    )
  })
})

/*
 * A plan used to carry the day it fired on in its own column, separate from the anchor
 * month in `starts_on`. Dropping that column without folding it into the date first
 * would reschedule every plan whose two fields disagreed — quietly, and months before
 * anybody noticed the invoice had arrived on the wrong day.
 */
describe('migrating a database written before the day moved into the start date', () => {
  /** Writes the old shape: `day_of_month` beside a `starts_on` that only anchors a month. */
  function writeOldPlan(path: string, plans: [string, number, string][]): void {
    let database = new DatabaseSync(path)

    database.exec(`
      CREATE TABLE recurrence_items (
        customer_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        description TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL,
        unit_price INTEGER NOT NULL,
        PRIMARY KEY (customer_id, position)
      ) STRICT
    `)

    database.exec(`
      CREATE TABLE recurrence_plans (
        customer_id TEXT PRIMARY KEY,
        day_of_month INTEGER NOT NULL,
        end_count INTEGER,
        end_kind TEXT NOT NULL,
        end_on TEXT,
        issued INTEGER NOT NULL,
        last_issued_on TEXT,
        outcome TEXT NOT NULL,
        paused_at TEXT,
        paused_by TEXT,
        period TEXT NOT NULL,
        starts_on TEXT NOT NULL
      ) STRICT
    `)

    let insert = database.prepare(
      `INSERT INTO recurrence_plans (
         customer_id, day_of_month, end_kind, issued, outcome, period, starts_on
       ) VALUES (?, ?, 'when-switched-off', 0, 'issued', 'monthly', ?)`,
    )
    let insertItem = database.prepare(
      `INSERT INTO recurrence_items (customer_id, position, description, quantity, unit, unit_price)
       VALUES (?, 1, 'Vedení kroužku školních médií — {mesic}', 1, 'ks', 450000)`,
    )
    for (let [id, dayOfMonth, startsOn] of plans) {
      insert.run(id, dayOfMonth, startsOn)
      insertItem.run(id)
    }

    database.close()
  }

  it('folds the old day into the start date instead of losing it', async () => {
    using file = temporaryFile()
    writeOldPlan(file.path, [['c1', 15, '2026-05-03']])

    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), null)

    // Was "anchored in May, fires on the 15th" — still is.
    let [plan] = await repository.listCustomerRecurrencePlans('c1')
    assert.equal(plan?.startsOn.toString(), '2026-05-15')
  })

  /*
   * The Údaje tab's columns land on a table that already has rows, so the migration has to
   * answer for every customer that was there before it. It answers with what they actually
   * are — e-mailed, paid by transfer — and refuses to answer the one question it cannot: a
   * Založeno date nobody recorded stays absent rather than becoming the day of the upgrade.
   *
   * The same open also runs the journalled migrations behind it, which is why the IČO is
   * read back off `identificationNumber`: a pre-journal file reaches today's shape through
   * both halves or through neither.
   */
  it('gives an existing customer the details columns without inventing an audit', async () => {
    using file = temporaryFile()

    let old = new DatabaseSync(file.path)
    old.exec(`
      CREATE TABLE customers (
        id TEXT PRIMARY KEY,
        archived INTEGER NOT NULL,
        cc_email TEXT NOT NULL,
        city TEXT NOT NULL,
        due_days INTEGER,
        email TEXT NOT NULL,
        founder TEXT NOT NULL,
        ico TEXT NOT NULL,
        name TEXT NOT NULL,
        note TEXT NOT NULL,
        phone TEXT NOT NULL,
        street TEXT NOT NULL,
        tax_number TEXT NOT NULL,
        zip TEXT NOT NULL
      ) STRICT
    `)
    old.exec(`
      INSERT INTO customers VALUES
        ('c1', 0, '', 'Brno', NULL, 'ucetni@skola11.external.test', '', '10000007',
         'ZŠ Příklad 11', '', '', 'Příkladná 11', '', '000 11')
    `)
    old.close()

    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), null)
    let customer = await repository.getCustomer('c1')

    assert.equal(customer?.identificationNumber, '10000007')
    assert.equal(customer?.delivery, 'email')
    assert.equal(customer?.payment, 'bank')
    assert.equal(customer?.contactName, '')
    assert.equal(customer?.created, null)
    assert.equal(customer?.updated, null)

    // The proof that matters: editing it now fills the audit in rather than staying blank.
    let edited = await repository.updateCustomer(
      'c1',
      { ...customer!, contactName: 'Klára Vzorová' },
      ISSUED_BY,
    )
    assert.equal(edited.updated?.by, ISSUED_BY)
    assert.equal(edited.created, null)
  })

  it('clamps a day the anchor month is too short for', async () => {
    using file = temporaryFile()
    writeOldPlan(file.path, [['c1', 31, '2026-02-10']])

    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), null)

    let [plan] = await repository.listCustomerRecurrencePlans('c1')
    assert.equal(plan?.startsOn.toString(), '2026-02-28')
  })

  it('drops the column, so the next save does not trip over a NOT NULL it never fills', async () => {
    using file = temporaryFile()
    writeOldPlan(file.path, [['c1', 1, '2026-05-01']])

    let database = openInvoiceDatabase(file.path)
    let repository = createSqliteInvoiceRepository(database, null)

    assert.equal(
      (database.prepare('PRAGMA table_info(recurrence_plans)').all() as { name: string }[]).some(
        (column) => column.name === 'day_of_month',
      ),
      false,
    )

    // The proof that matters: a write still works against the migrated file.
    let owner = await repository.createCustomer(
      {
        ccEmail: '',
        city: 'Brno',
        contactName: '',
        delivery: 'email',
        dueDays: null,
        email: 'ucetni@skola11.external.test',
        founder: '',
        identificationNumber: '10000007',
        name: 'ZŠ Příklad 11',
        note: '',
        payment: 'bank',
        phone: '',
        rounding: 'none' as const,
        street: 'Příkladná 11',
        taxNumber: '',
        zip: '000 11',
      },
      ISSUED_BY,
    )

    let saved = await repository.createRecurrencePlan(owner.id, {
      end: { kind: 'when-switched-off' },
      items: [
        { description: 'Nájem sálu', position: 1, quantity: 1, unit: 'ks', unitPrice: 900000 },
      ],
      name: 'Nájem sálu',
      orderNumber: '',
      outcome: 'issued',
      period: 'quarterly',
      startsOn: Temporal.PlainDate.from('2026-09-05'),
    })

    assert.equal(saved.startsOn.toString(), '2026-09-05')
  })

  it('leaves an already-migrated file alone', async () => {
    using file = temporaryFile()

    let first = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    await first.createCustomer(
      {
        ccEmail: '',
        city: 'Brno',
        contactName: '',
        delivery: 'email',
        dueDays: null,
        email: 'ucetni@skola11.external.test',
        founder: '',
        identificationNumber: '10000007',
        name: 'ZŠ Příklad 11',
        note: '',
        payment: 'bank',
        phone: '',
        rounding: 'none' as const,
        street: 'Příkladná 11',
        taxNumber: '',
        zip: '000 11',
      },
      ISSUED_BY,
    )

    // Opening twice must not throw on a column that is no longer there.
    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), null)
    assert.equal((await repository.listCustomers()).length, 1)
  })
})

/*
 * A file written when a customer could hold only one standing order: the plan keyed by
 * the customer, the items hanging off the same id, and no name anywhere. Rebuilding it is
 * the one migration in this app that has to invent data — the name — so what it invents
 * is worth pinning down.
 */
describe('migrating a database written before plans had ids and names', () => {
  function writeCustomerKeyedPlan(path: string, description: string): void {
    let database = new DatabaseSync(path)

    database.exec(`
      CREATE TABLE recurrence_plans (
        customer_id TEXT PRIMARY KEY,
        end_count INTEGER,
        end_kind TEXT NOT NULL,
        end_on TEXT,
        issued INTEGER NOT NULL,
        last_issued_on TEXT,
        outcome TEXT NOT NULL,
        paused_at TEXT,
        paused_by TEXT,
        period TEXT NOT NULL,
        starts_on TEXT NOT NULL
      ) STRICT
    `)
    database.exec(`
      CREATE TABLE recurrence_items (
        customer_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        description TEXT NOT NULL,
        quantity REAL NOT NULL,
        unit TEXT NOT NULL,
        unit_price INTEGER NOT NULL,
        PRIMARY KEY (customer_id, position)
      ) STRICT
    `)

    database
      .prepare(
        `INSERT INTO recurrence_plans (
           customer_id, end_kind, issued, outcome, period, starts_on
         ) VALUES ('c1', 'when-switched-off', 4, 'issued', 'monthly', '2026-05-01')`,
      )
      .run()
    database
      .prepare(
        `INSERT INTO recurrence_items (customer_id, position, description, quantity, unit, unit_price)
         VALUES ('c1', 1, ?, 1, 'ks', 840000)`,
      )
      .run(description)

    database.close()
  }

  it('gives the plan an id and carries its lines across', async () => {
    using file = temporaryFile()
    writeCustomerKeyedPlan(file.path, 'Nájem sálu — Příkladná 11')

    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), null)
    let [plan] = await repository.listCustomerRecurrencePlans('c1')

    assert.notEqual(plan, undefined)
    assert.equal(plan?.customerId, 'c1')
    assert.equal(plan?.issued, 4, 'the counter has to survive, or "zbývá" restarts')
    assert.equal(plan?.items.length, 1)
    assert.equal(plan?.items[0]?.unitPrice, 840000)
    assert.equal((await repository.getRecurrencePlan(plan!.id))?.name, 'Nájem sálu — Příkladná 11')
  })

  /* A name reading "Vedení kroužku — {mesic} {rok}" would be a template leaking into a label. */
  it('names it after the first line, without the marks', async () => {
    using file = temporaryFile()
    writeCustomerKeyedPlan(file.path, 'Vedení kroužku školních médií — {mesic} {rok}')

    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), null)
    let [plan] = await repository.listCustomerRecurrencePlans('c1')

    assert.equal(plan?.name, 'Vedení kroužku školních médií')
  })

  it('mints the next id past the ones it just created', async () => {
    using file = temporaryFile()
    writeCustomerKeyedPlan(file.path, 'Nájem sálu')

    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), null)
    let owner = await repository.createCustomer(
      {
        ccEmail: '',
        city: 'Brno',
        contactName: '',
        delivery: 'email',
        dueDays: null,
        email: 'ucetni@skola11.external.test',
        founder: '',
        identificationNumber: '10000007',
        name: 'ZŠ Příklad 11',
        note: '',
        payment: 'bank',
        phone: '',
        rounding: 'none' as const,
        street: 'Příkladná 11',
        taxNumber: '',
        zip: '000 11',
      },
      ISSUED_BY,
    )

    let created = await repository.createRecurrencePlan(owner.id, {
      end: { kind: 'when-switched-off' },
      items: [
        { description: 'Správa webu', position: 1, quantity: 1, unit: 'ks', unitPrice: 1200000 },
      ],
      name: 'Správa webu',
      orderNumber: '',
      outcome: 'issued',
      period: 'yearly',
      startsOn: Temporal.PlainDate.from('2026-09-01'),
    })

    let migrated = (await repository.listCustomerRecurrencePlans('c1'))[0]
    assert.notEqual(created.id, migrated?.id, 'a fresh plan must not reuse a migrated id')
  })
})

/*
 * The two migrations that only add a column. A file is aged by dropping the column back
 * off rather than by hand-writing the old schema: the point is that reopening restores it
 * and the next insert works, and that is the same whichever way the column went missing.
 */
describe('migrating a database that predates the columns added since', () => {
  function ageBy(path: string, statements: string[]): void {
    let database = new DatabaseSync(path)
    for (let statement of statements) database.exec(statement)
    database.close()
  }

  it('gives an older invoices table its pointer back at the rule', async () => {
    using file = temporaryFile()
    createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    ageBy(file.path, ['ALTER TABLE invoices DROP COLUMN recurrence_id'])

    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), null)
    let created = await repository.createDraft(draft(), ISSUED_BY)

    assert.equal(created.recurrenceId, null)
    assert.equal((await repository.getInvoice(created.id))?.recurrenceId, null)
  })

  it('gives an older plans table somewhere to record that it was ended', async () => {
    using file = temporaryFile()
    let first = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), emptyState())
    let owner = await first.createCustomer(
      {
        ccEmail: '',
        city: 'Brno',
        contactName: '',
        delivery: 'email',
        dueDays: null,
        email: 'ucetni@skola11.external.test',
        founder: '',
        identificationNumber: '10000007',
        name: 'ZŠ Příklad 11',
        note: '',
        payment: 'bank',
        phone: '',
        rounding: 'none' as const,
        street: 'Příkladná 11',
        taxNumber: '',
        zip: '000 11',
      },
      ISSUED_BY,
    )
    let plan = await first.createRecurrencePlan(owner.id, {
      end: { kind: 'when-switched-off' },
      items: [{ description: 'Nájem', position: 1, quantity: 1, unit: 'ks', unitPrice: 900000 }],
      name: 'Nájem sálu',
      orderNumber: '',
      outcome: 'issued',
      period: 'monthly',
      startsOn: Temporal.PlainDate.from('2026-09-01'),
    })

    ageBy(file.path, [
      'ALTER TABLE recurrence_plans DROP COLUMN ended_at',
      'ALTER TABLE recurrence_plans DROP COLUMN ended_by',
    ])

    let repository = createSqliteInvoiceRepository(openInvoiceDatabase(file.path), null)
    let ended = await repository.endRecurrence(plan.id, ISSUED_BY)

    assert.equal(ended.ended?.by, ISSUED_BY)
    assert.equal((await repository.getRecurrencePlan(plan.id))?.ended?.by, ISSUED_BY)
  })
})

/*
 * `invoices.issuer_hash` is a foreign key into a table addressed by content, so what
 * `hashIssuer` mixes in is not an implementation detail — it is the address every issued
 * invoice already holds. Change the recipe and every stored invoice points at a row that
 * no longer exists.
 *
 * This nearly happened when the signature moved to disk: the hash went from covering a
 * `data:` URI to covering a storage key. It was safe only because every signature was
 * null, and both recipes hash null in the same position. The pin below is here so the
 * next change to that function has to be deliberate.
 *
 * It changed once since, deliberately, on 2026-08-04: `qrOnInvoice` joined `IssuingParty`
 * and therefore the recipe. Two parties that print differently must not share an address,
 * and this one decides whether a QR code is printed.
 *
 * Nothing dangles as a result, which is worth spelling out because the paragraph above
 * reads as though it would. Rows already in `issuing_parties` keep their hash, invoices
 * keep the hash they were issued under, and `20260804080000_qr_on_issuing_party` backfills
 * the new column to `1` — which is what those documents actually carried. What a changed
 * recipe costs is one extra row the first time a party is stamped after the change, since
 * the same settings now hash to a different address.
 */
describe('the address an issued invoice files its issuer under', () => {
  /* Every value below is mixed into the pinned hash, so changing one moves the pin with it. */
  async function issueUnder(path: string): Promise<string> {
    let database = openInvoiceDatabase(path)
    let repository = createSqliteInvoiceRepository(database, emptyState())
    let settings = await repository.getSettings()

    await repository.saveSettings({
      ...settings,
      invoice: { ...settings.invoice, footer: 'Patička.', vatNote: 'Nejsme plátci DPH.' },
      supplier: {
        accountNumber: '123456789/0800',
        city: 'Brno',
        email: 'fakturace@external.test',
        iban: 'CZ6508000000000123456789',
        ico: '12345678',
        name: 'Spolek',
        registration: 'Zapsáno u KS v Brně.',
        street: 'Ulice 1',
        web: 'external.test',
        zip: '000 05',
      },
    })

    let invoice = await repository.issueInvoice(
      (await repository.createDraft(draft(), ISSUED_BY)).id,
      EDITOR,
    )

    return String(
      database.prepare('SELECT issuer_hash FROM invoices WHERE id = ?').get(invoice.id)?.[
        'issuer_hash'
      ],
    )
  }

  it('is the same hash it has always been', async () => {
    using file = temporaryFile()

    assert.equal(
      await issueUnder(file.path),
      'da456e79829a74669b7a1af0bb227830cfc66733e6a6649ee44b3fbdc66eb789',
    )
  })
})

/*
 * `20260913100000_signed_corrections` rewrites amounts that already exist, in three tables at
 * once, and the third of them is JSON. The runner tests prove it runs; these prove what it does —
 * against a corrective document written the old way, with a filed version, read back through the
 * repository the app uses.
 */
describe('corrective documents stored before their sign was data', () => {
  let migration = join(MIGRATIONS_DIRECTORY, '20260913100000_signed_corrections')
  /* Applied after it as the runner would, because on SQLite 3.54 that migration leaves the
     snapshot's items as a string and this one is what makes them an array again. */
  let repair = join(MIGRATIONS_DIRECTORY, '20261228220000_snapshot_items_as_array')

  it('turns a positive corrective document into a decrease, version snapshot included', async () => {
    let database = openInvoiceDatabase(':memory:')
    let repository = createSqliteInvoiceRepository(database, emptyState())
    let created = await repository.createDraft(draft(), ISSUED_BY)
    let invoice = await repository.issueInvoice(created.id, EDITOR)
    let document = await repository.issueCorrection(
      invoice.id,
      { actKey: null, change: -5000, dueDate: null, issueDate: REFERENCE, reason: 'Sleva' },
      EDITOR,
    )
    await repository.recordDocumentVersion(
      document.id,
      {
        createdBy: ISSUED_BY,
        fileId: 'drive-file-1',
        fileName: 'opravny-doklad-ODD20260001.pdf',
        fileUrl: 'https://drive.example/drive-file-1',
        id: 'dv1',
        sha256: 'a'.repeat(64),
        sizeBytes: 84_000,
        snapshot: document,
      },
      ISSUED_BY,
    )

    /* The old shape, by the migration's own inverse: every figure positive again. */
    database.exec(readFileSync(join(migration, 'down.sql'), 'utf8'))
    let legacy = await repository.getInvoice(document.id)
    assert.equal(legacy?.total, 5000)
    assert.equal(legacy?.versions[0]?.snapshot.items[0]?.unitPrice, 5000)

    database.exec(readFileSync(join(migration, 'up.sql'), 'utf8'))
    database.exec(readFileSync(join(repair, 'up.sql'), 'utf8'))
    let migrated = await repository.getInvoice(document.id)

    assert.equal(migrated?.total, -5000)
    assert.equal(migrated?.items[0]?.unitPrice, -5000)
    assert.equal(migrated?.items[0]?.total, -5000)
    assert.equal(migrated?.versions[0]?.snapshot.total, -5000)
    assert.equal(migrated?.versions[0]?.snapshot.items[0]?.unitPrice, -5000)
    assert.equal(migrated?.versions[0]?.snapshot.items[0]?.total, -5000)
    assert.equal((await repository.getInvoice(invoice.id))?.total, 20000, 'the invoice untouched')
  })
})

describe('a filed snapshot whose items were stored as a string', () => {
  let migration = join(MIGRATIONS_DIRECTORY, '20261228220000_snapshot_items_as_array')

  it('gets its items back as an array and leaves a well-formed snapshot as it was', async () => {
    let database = openInvoiceDatabase(':memory:')
    let repository = createSqliteInvoiceRepository(database, emptyState())
    let created = await repository.createDraft(draft(), ISSUED_BY)
    let invoice = await repository.issueInvoice(created.id, EDITOR)
    for (let id of ['dv1', 'dv2']) {
      await repository.recordDocumentVersion(
        invoice.id,
        {
          createdBy: ISSUED_BY,
          fileId: `drive-${id}`,
          fileName: `faktura-${id}.pdf`,
          fileUrl: `https://drive.example/${id}`,
          id,
          sha256: 'a'.repeat(64),
          sizeBytes: 84_000,
          snapshot: invoice,
        },
        ISSUED_BY,
      )
    }
    let wellFormed = (
      database.prepare("SELECT snapshot FROM document_versions WHERE id = 'dv2'").get() as {
        snapshot: string
      }
    ).snapshot

    /* What `20260913100000_signed_corrections` writes on SQLite 3.54: the array passed through a
       scalar subquery, which drops its JSON subtype, so `json_set` stores the array's text. */
    database.exec(`
      UPDATE document_versions
         SET snapshot = json_set(snapshot, '$.items', (SELECT json_extract(snapshot, '$.items')))
       WHERE id = 'dv1'
    `)
    let broken = database
      .prepare(
        "SELECT json_type(snapshot, '$.items') AS type FROM document_versions WHERE id = 'dv1'",
      )
      .get() as { type: string }
    assert.equal(broken.type, 'text')

    database.exec(readFileSync(join(migration, 'up.sql'), 'utf8'))

    let stored = await repository.getInvoice(invoice.id)
    assert.equal(stored?.versions.length, 2)
    for (let version of stored?.versions ?? []) {
      assert.ok(Array.isArray(version.snapshot.items), `${version.id} holds an array`)
      assert.equal(version.snapshot.items[0]?.unitPrice, invoice.items[0]?.unitPrice)
    }
    let untouched = (
      database.prepare("SELECT snapshot FROM document_versions WHERE id = 'dv2'").get() as {
        snapshot: string
      }
    ).snapshot
    assert.equal(untouched, wellFormed)
  })
})

describe('payments stored while they still had a note', () => {
  let migration = join(MIGRATIONS_DIRECTORY, '20260913150000_drop_payment_note')

  it('keeps the payment and loses only the note', async () => {
    let database = openInvoiceDatabase(':memory:')
    let repository = createSqliteInvoiceRepository(database, emptyState())
    let created = await repository.createDraft(draft(), ISSUED_BY)
    let invoice = await repository.issueInvoice(created.id, EDITOR)

    database.exec(readFileSync(join(migration, 'down.sql'), 'utf8'))
    database.exec(`
      INSERT INTO payments (id, invoice_id, act_key, amount, confirmed, method, note, paid_on, seq)
      VALUES ('p1', '${invoice.id}', NULL, 5000, 1, 'bank', 'VS z výpisu', '2026-08-01', 0)
    `)
    database.exec(readFileSync(join(migration, 'up.sql'), 'utf8'))

    let columns = database.prepare('PRAGMA table_info(payments)').all() as { name: string }[]
    assert.ok(!columns.some((column) => column.name === 'note'), 'the column is gone')

    let migrated = await repository.getInvoice(invoice.id)
    assert.equal(migrated?.payments.length, 1)
    assert.equal(migrated?.payments[0]?.amount, 5000)
  })
})

/*
 * `20260921190000_customer_country_and_identification_number` renames a field the document
 * keeps a second copy of: `document_versions.snapshot` is a whole invoice as JSON, billed
 * party included. The columns are the half a type error would have caught — this is the half
 * that would have gone unnoticed, because a filed version whose IČO has quietly become
 * `undefined` still renders, just without the number the customer's own PDF carries.
 */
describe('a record and a filed document written before the IČO was a register number', () => {
  let migration = join(
    MIGRATIONS_DIRECTORY,
    '20260921190000_customer_country_and_identification_number',
  )

  it('carries the number across the rename, on the record and inside the snapshot', async () => {
    let database = openInvoiceDatabase(':memory:')
    let repository = createSqliteInvoiceRepository(database, emptyState())
    let customer = await repository.createCustomer(
      {
        ccEmail: '',
        city: 'Brno',
        contactName: '',
        delivery: 'email',
        dueDays: null,
        email: 'ucetni@skola11.external.test',
        founder: '',
        identificationNumber: '10000007',
        name: 'ZŠ Příklad 11',
        note: '',
        payment: 'bank',
        phone: '',
        rounding: 'none',
        street: 'Příkladná 11',
        taxNumber: '',
        zip: '000 11',
      },
      ISSUED_BY,
    )
    let created = await repository.createDraft(
      { ...draft(), customer: { ...draft().customer, identificationNumber: '10000007' } },
      ISSUED_BY,
    )
    let invoice = await repository.issueInvoice(created.id, EDITOR)
    await repository.recordDocumentVersion(
      invoice.id,
      {
        createdBy: ISSUED_BY,
        fileId: 'drive-file-1',
        fileName: 'faktura-20260001.pdf',
        fileUrl: 'https://drive.example/drive-file-1',
        id: 'dv1',
        sha256: 'a'.repeat(64),
        sizeBytes: 84_000,
        snapshot: invoice,
      },
      ISSUED_BY,
    )

    /* The old shape, by the migration's own inverse — column names, country and JSON key. */
    database.exec(readFileSync(join(migration, 'down.sql'), 'utf8'))
    let stored = database.prepare('SELECT snapshot FROM document_versions').get() as {
      snapshot: string
    }
    let legacy = JSON.parse(stored.snapshot) as { customer: Record<string, string> }
    assert.equal(legacy.customer['ico'], '10000007', 'the inverse did not put the old key back')
    assert.equal(legacy.customer['identificationNumber'], undefined)

    database.exec(readFileSync(join(migration, 'up.sql'), 'utf8'))

    assert.equal((await repository.getCustomer(customer.id))?.identificationNumber, '10000007')
    let migrated = await repository.getInvoice(invoice.id)
    assert.equal(migrated?.customer.identificationNumber, '10000007')
    assert.equal(migrated?.versions[0]?.snapshot.customer.identificationNumber, '10000007')
  })
})
