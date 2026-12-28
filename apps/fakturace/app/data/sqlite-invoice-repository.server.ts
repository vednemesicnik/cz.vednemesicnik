import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

import type { Account, AccountId, Actor } from '../domain/account.ts'
import { GOOGLE_PROVIDER } from '../domain/account.ts'
import type { Customer, CustomerAudit, CustomerId } from '../domain/customer.ts'
import { isDeletable, readDelivery, readPayment, summariseCustomer } from '../domain/customer.ts'
import { today } from '../domain/dates.ts'
import type { DocumentVersion } from '../domain/document-version.ts'
import type { DocumentSeries, NumberLedger } from '../domain/invoice-number.ts'
import {
  allocateDocumentNumber,
  createNumberLedger,
  ledgerKey,
  reconcileNumberLedger,
} from '../domain/invoice-number.ts'
import type {
  BillingParty,
  Invoice,
  InvoiceEvent,
  InvoiceEventKind,
  InvoiceId,
  InvoiceItem,
  InvoiceStatus,
  IssuingParty,
  Payment,
  PaymentMethod,
  SendChannel,
  Settings,
  SignatureImage,
  Supplier,
} from '../domain/invoice.ts'
import {
  compareByNewest,
  DEFAULT_ISSUER_LABEL,
  issuerDiffers,
  readInvoiceDelivery,
  readInvoicePayment,
  readIssuerLabel,
  toIssuingParty,
} from '../domain/invoice.ts'
import { readRounding } from '../domain/public/money.ts'
import { DEFAULT_UNITS, readUnits } from '../domain/public/units.ts'
import type {
  RecurrenceEnd,
  RecurrenceId,
  RecurrenceItem,
  RecurrenceOutcome,
  RecurrencePeriod,
  RecurrencePlan,
} from '../domain/recurrence.ts'
import { dueIssueDate, SCHEDULER } from '../domain/recurrence.ts'
import { createSeedSettings, createSeedState, type RepositoryState } from './fixtures.server.ts'
import { repositoryError, type InvoiceRepository } from './invoice-repository.ts'
import type { Issuing } from './invoice-transitions.ts'
import {
  applyCancel,
  applyEdit,
  applyInternalNote,
  applyIssue,
  applyPayment,
  applyPaymentRemoval,
  applyPaymentReversal,
  applyPaymentUpdate,
  applyPrinted,
  applyRefund,
  applyDocumentVersion,
  applyRefiledDocument,
  applyRecurrenceEnd,
  applyRecurrencePause,
  applyRecurrencePlanEdit,
  applyRecurrenceResume,
  applyRecurrenceRun,
  applyRecurrenceSource,
  applyReminder,
  applyReturnForCorrection,
  applyDeliveryAddress,
  applySend,
  applyUndelivered,
  applyWriteOff,
  applyWriteOffReversal,
  assertCorrectable,
  assertDeletable,
  assertIssuable,
  buildCorrection,
  buildDraft,
  buildDuplicate,
  buildRecurrencePlan,
  buildRecurringDraft,
  recurrenceOutcome,
} from './invoice-transitions.ts'
import { applyMigrations } from './migrations.server.ts'

/**
 * The durable store: SQLite through `node:sqlite`, no dependency added.
 *
 * It passes the same contract suite the in-memory store does, and the rules of every
 * transition come from `invoice-transitions.ts` rather than being written a second
 * time here. What is genuinely this file's own is the schema, the mapping between
 * rows and the domain, and the two guarantees a real database is here to provide:
 *
 * - **`UNIQUE` on the document number.** The in-memory store defends against a
 *   duplicate by serialising allocation; here a duplicate is impossible even if the
 *   defence has a hole, which for a tax document is the difference that matters.
 * - **A transaction round allocate-then-write.** `DatabaseSync` is synchronous and
 *   nothing inside a transaction awaits, so the critical section the mutex stood in
 *   for is now held by the database — and unlike the mutex it also survives a crash
 *   halfway through, rolling back rather than leaving an invoice with no items.
 *
 * ## Dates and money in the file
 *
 * Dates are ISO text (`2026-07-30`, `2026-07-30T14:28:00`), not epoch numbers: they
 * sort correctly as text, `Temporal` round-trips them exactly, and the nightly Drive
 * snapshot stays something a person can read when it is the only copy left. Money is
 * integer hellers, as everywhere else in the app.
 *
 * ## Why nothing is cloned on the way out
 *
 * The in-memory store has to copy records defensively, because handing out a
 * reference would let a caller mutate storage. Here every read builds fresh objects
 * out of rows, so there is nothing to defend — the same contract test passes for a
 * structural reason instead of a disciplined one.
 */

/*
 * The recurrence tables as they stood the day plans gained ids and names.
 *
 * Frozen, and deliberately not the live schema any more — that moved to
 * `db/migrations/20260801000000_initial_schema/up.sql`. `migrateToNamedPlans` below
 * rebuilds these two tables by dropping and recreating them, and a rebuild has to produce
 * the shape of its own moment. If it recreated whatever the schema has since grown into,
 * it would be claiming to have written columns it knows nothing about.
 *
 * The two copies are meant to drift apart. That one is where the shape goes on evolving;
 * this one is a fixed point inside a migration that will never be edited again.
 */
const RECURRENCE_SCHEMA = `
CREATE TABLE IF NOT EXISTS recurrence_plans (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  end_count INTEGER,
  end_kind TEXT NOT NULL,
  end_on TEXT,
  ended_at TEXT,
  ended_by TEXT,
  issued INTEGER NOT NULL,
  last_issued_on TEXT,
  name TEXT NOT NULL,
  order_number TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL,
  paused_at TEXT,
  paused_by TEXT,
  period TEXT NOT NULL,
  starts_on TEXT NOT NULL,
  CHECK (
    (end_kind = 'after-count' AND end_count IS NOT NULL AND end_on IS NULL) OR
    (end_kind = 'on-date' AND end_on IS NOT NULL AND end_count IS NULL) OR
    (end_kind = 'when-switched-off' AND end_count IS NULL AND end_on IS NULL)
  )
) STRICT;

/* Every read of the recurrence tab is "this customer's plans", so it gets an index. */
CREATE INDEX IF NOT EXISTS recurrence_plans_customer ON recurrence_plans (customer_id);

/*
 * The lines every invoice the plan writes is made of. Replaced wholesale on save, the
 * same way an invoice's items are: an edit renumbers them.
 *
 * No line total, unlike invoice_items. A plan is not a document — the total is arithmetic
 * done at issue, and storing it here would be a second copy of a price that the design is
 * emphatic must have exactly one home.
 */
CREATE TABLE IF NOT EXISTS recurrence_items (
  recurrence_id TEXT NOT NULL REFERENCES recurrence_plans (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  quantity REAL NOT NULL,
  unit TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (recurrence_id, position)
) STRICT;
`

/**
 * Opens the database and brings it up to the current schema.
 *
 * `WAL` so a long read cannot block a write, and `foreign_keys` because the schema
 * leans on `ON DELETE CASCADE` to clear a discarded draft's items — SQLite leaves
 * that off by default, which would silently orphan them.
 *
 * ## Why the legacy upgrades run first
 *
 * The schema itself now lives in `db/migrations`, journalled, and `applyMigrations`
 * puts it in place. The seven functions below predate that journal: they upgrade a file
 * written by older code, and several of them cannot be expressed as SQL at all — one
 * folds a day into a date through `Temporal`, another invents a plan's name out of its
 * first line with a regular expression. So they stay in JavaScript, and they run before
 * the migrations rather than after.
 *
 * Before, because `migrateToNamedPlans` upgrades by dropping the recurrence tables and
 * recreating them. Run it after a migration that had just added a column to those
 * tables and the column would vanish while the journal went on saying it was applied —
 * the one failure here that would be silent, and about a customer's standing orders.
 *
 * Running first, each one has to tolerate a database where its table does not exist yet,
 * which on a fresh file is every one of them. Hence the guards.
 */
export function openInvoiceDatabase(location: string): DatabaseSync {
  let database = new DatabaseSync(location)

  database.exec('PRAGMA journal_mode = WAL')
  database.exec('PRAGMA foreign_keys = ON')
  // A writer holding the lock is a millisecond away; failing instantly would turn a
  // rare overlap into a 500.
  database.exec('PRAGMA busy_timeout = 5000')

  migrate(database)
  migrateToNamedPlans(database)
  migrateToEndablePlans(database)
  migrateToSourcedInvoices(database)
  migrateToDetailedCustomers(database)
  migrateToOrderedInvoices(database)
  migrateToRoundedInvoices(database)

  applyMigrations(database)

  return database
}

function hasTable(database: DatabaseSync, table: string): boolean {
  return (
    database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) !==
    undefined
  )
}

function hasColumn(database: DatabaseSync, table: string, column: string): boolean {
  return (database.prepare(`PRAGMA table_info(${table})`).all() as unknown as Row[]).some(
    (row) => text(row['name']) === column,
  )
}

/**
 * Brings an older file up to the schema above.
 *
 * `CREATE TABLE IF NOT EXISTS` does nothing to a table that already exists, so a column
 * this file has stopped writing is still sitting there declared `NOT NULL` — and the
 * next insert that omits it fails. Dropping it is the migration.
 *
 * ## Why the dates are rewritten first
 *
 * `recurrence_plans.day_of_month` used to hold the day the plan fired on, separately from
 * `starts_on`, which held only the anchor month. The two could disagree, and where they
 * did, dropping the column on its own would quietly move the plan: one anchored
 * `2026-05-03` but firing on the 15th would start firing on the 3rd, and the customer
 * would get an invoice twelve days early with nothing in the history to explain it.
 * Folding the old day into `starts_on` first preserves the schedule exactly — it is the
 * same arithmetic `occurrence` used to do, done once and stored.
 */
function migrate(database: DatabaseSync): void {
  if (!hasColumn(database, 'recurrence_plans', 'day_of_month')) return

  let update = database.prepare(
    'UPDATE recurrence_plans SET starts_on = :starts_on WHERE customer_id = :customer_id',
  )

  for (let row of database
    .prepare('SELECT customer_id, day_of_month, starts_on FROM recurrence_plans')
    .all() as unknown as Row[]) {
    let startsOn = Temporal.PlainDate.from(text(row['starts_on']))
    let day = Math.min(integer(row['day_of_month']), startsOn.daysInMonth)

    update.run({
      customer_id: text(row['customer_id']),
      starts_on: startsOn.with({ day }).toString(),
    })
  }

  database.exec('ALTER TABLE recurrence_plans DROP COLUMN day_of_month')
}

/**
 * A name for a plan that predates plans having names.
 *
 * The first line is the best guess available and usually the right one — the design's own
 * rules are called things like "Nájem sálu — Příkladná 11", which is what the line says.
 * The marks come out because a name reading "Vedení kroužku — {mesic} {rok}" would be the
 * only place in the app where a template leaked into a label.
 */
function nameFromFirstItem(description: string): string {
  let name = description
    .replace(/\{\w+\}/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s—–-]+$/, '')
    .trim()

  return name === '' ? 'Opakování' : name
}

/**
 * Rebuilds a plan table that was keyed by the customer.
 *
 * There used to be at most one standing order per customer, so the customer's id was the
 * key and the items hung off it. A customer can now hold several, which means a key and a
 * name of their own — and neither can be added in place, because the old primary key has
 * to stop being one.
 *
 * Read everything out, drop both tables, let the schema above recreate them, put the rows
 * back with minted ids. Foreign keys go off for the duration: `recurrence_items` points at
 * the table being dropped, and enforcing that mid-rebuild would refuse the one statement
 * the rebuild is made of.
 */
/** The invoice's pointer back at the plan that wrote it — purely additive. */
function migrateToSourcedInvoices(database: DatabaseSync): void {
  if (!hasTable(database, 'invoices')) return
  if (hasColumn(database, 'invoices', 'recurrence_id')) return

  database.exec('ALTER TABLE invoices ADD COLUMN recurrence_id TEXT')
}

/**
 * The customer's purchase order, on the document and on the rule that writes it.
 *
 * Blank for everything already there, and that is the truthful answer rather than a
 * convenient one: nobody recorded an order against those invoices, and the number could
 * not be guessed from anything on them. A blank asks; a guess would be quoted to an
 * accounts department.
 */
function migrateToOrderedInvoices(database: DatabaseSync): void {
  if (hasTable(database, 'invoices') && !hasColumn(database, 'invoices', 'order_number')) {
    database.exec("ALTER TABLE invoices ADD COLUMN order_number TEXT NOT NULL DEFAULT ''")
  }
  if (
    hasTable(database, 'recurrence_plans') &&
    !hasColumn(database, 'recurrence_plans', 'order_number')
  ) {
    database.exec("ALTER TABLE recurrence_plans ADD COLUMN order_number TEXT NOT NULL DEFAULT ''")
  }
}

/**
 * How an invoice rounds off, on the document and as the customer's default.
 *
 * `none` for everything already stored, and that is not a convenience — it is what those
 * documents actually say. Their `total` is the untouched sum of their lines, so claiming
 * they were rounded to whole crowns would put a rounding line on a reprint that the
 * original never had, and the customer has the original.
 */
function migrateToRoundedInvoices(database: DatabaseSync): void {
  if (hasTable(database, 'invoices') && !hasColumn(database, 'invoices', 'rounding')) {
    database.exec("ALTER TABLE invoices ADD COLUMN rounding TEXT NOT NULL DEFAULT 'none'")
  }
  if (hasTable(database, 'customers') && !hasColumn(database, 'customers', 'rounding')) {
    database.exec("ALTER TABLE customers ADD COLUMN rounding TEXT NOT NULL DEFAULT 'none'")
  }
}

/**
 * The fields the design's *Údaje* tab shows and the record did not hold.
 *
 * All eight arrive with a default, which is what makes this an `ADD COLUMN` on a table
 * that already has rows: `cz`, `email` and `bank` are what a customer is unless somebody
 * says otherwise, and the audit pair is left blank rather than invented —
 * a *Založeno* date nobody recorded is worse than no date, because it reads as recorded.
 *
 * `country` is still added here although the app no longer has the field: this runs before
 * the journal, so a pre-journal database gets the column and the migration that drops it
 * runs afterwards. What could not stay is the **sentinel** — asking after `country` on a
 * database that has been through both would find it gone and add all eight a second time,
 * which fails on the first duplicate. `contact_name` arrives with it and survives.
 */
function migrateToDetailedCustomers(database: DatabaseSync): void {
  if (!hasTable(database, 'customers')) return
  if (hasColumn(database, 'customers', 'contact_name')) return

  for (let column of [
    "contact_name TEXT NOT NULL DEFAULT ''",
    "country TEXT NOT NULL DEFAULT 'cz'",
    "created_by TEXT NOT NULL DEFAULT ''",
    "created_on TEXT NOT NULL DEFAULT ''",
    "delivery TEXT NOT NULL DEFAULT 'email'",
    "payment TEXT NOT NULL DEFAULT 'bank'",
    "updated_by TEXT NOT NULL DEFAULT ''",
    "updated_on TEXT NOT NULL DEFAULT ''",
  ]) {
    database.exec(`ALTER TABLE customers ADD COLUMN ${column}`)
  }
}

function migrateToEndablePlans(database: DatabaseSync): void {
  if (!hasTable(database, 'recurrence_plans')) return
  if (hasColumn(database, 'recurrence_plans', 'ended_at')) return

  database.exec('ALTER TABLE recurrence_plans ADD COLUMN ended_at TEXT')
  database.exec('ALTER TABLE recurrence_plans ADD COLUMN ended_by TEXT')
}

function migrateToNamedPlans(database: DatabaseSync): void {
  if (!hasTable(database, 'recurrence_plans')) return
  if (hasColumn(database, 'recurrence_plans', 'id')) return

  let plans = database.prepare('SELECT * FROM recurrence_plans').all() as unknown as Row[]
  // The items table is only worth reading when it, too, is still keyed by the customer.
  // A file whose plans are old but whose items table the schema above has just created
  // has nothing in it to carry over.
  let items = hasColumn(database, 'recurrence_items', 'customer_id')
    ? (database
        .prepare('SELECT * FROM recurrence_items ORDER BY customer_id, position')
        .all() as unknown as Row[])
    : []

  let ids = new Map<string, string>()
  plans.forEach((plan, index) => ids.set(text(plan['customer_id']), `r${index + 1}`))

  database.exec('PRAGMA foreign_keys = OFF')
  database.exec('DROP TABLE recurrence_items')
  database.exec('DROP TABLE recurrence_plans')
  database.exec(RECURRENCE_SCHEMA)

  /*
   * Normally the schema's business, and created here because this runs before the
   * migrations do. The rebuild mints ids, and the counter that stops the next plan
   * reusing one of them has to have somewhere to be written.
   */
  database.exec(`
    CREATE TABLE IF NOT EXISTS identity_counters (
      name TEXT PRIMARY KEY,
      next INTEGER NOT NULL
    ) STRICT
  `)

  let insertPlan = database.prepare(
    `INSERT INTO recurrence_plans (
       id, customer_id, end_count, end_kind, end_on, issued, last_issued_on,
       name, outcome, paused_at, paused_by, period, starts_on
     ) VALUES (
       :id, :customer_id, :end_count, :end_kind, :end_on, :issued, :last_issued_on,
       :name, :outcome, :paused_at, :paused_by, :period, :starts_on
     )`,
  )
  let insertItem = database.prepare(
    `INSERT INTO recurrence_items (recurrence_id, position, description, quantity, unit, unit_price)
     VALUES (:recurrence_id, :position, :description, :quantity, :unit, :unit_price)`,
  )

  for (let plan of plans) {
    let customerId = text(plan['customer_id'])
    let first = items.find((item) => text(item['customer_id']) === customerId)

    insertPlan.run({
      customer_id: customerId,
      end_count: plan['end_count'],
      end_kind: text(plan['end_kind']),
      end_on: plan['end_on'],
      id: ids.get(customerId)!,
      issued: integer(plan['issued']),
      last_issued_on: plan['last_issued_on'],
      name: nameFromFirstItem(first === undefined ? '' : text(first['description'])),
      outcome: text(plan['outcome']),
      paused_at: plan['paused_at'],
      paused_by: plan['paused_by'],
      period: text(plan['period']),
      starts_on: text(plan['starts_on']),
    })
  }

  for (let item of items) {
    let recurrenceId = ids.get(text(item['customer_id']))
    if (recurrenceId === undefined) continue

    insertItem.run({
      description: text(item['description']),
      position: integer(item['position']),
      quantity: decimal(item['quantity']),
      recurrence_id: recurrenceId,
      unit: text(item['unit']),
      unit_price: integer(item['unit_price']),
    })
  }

  // So the next plan created does not mint an id one of these already holds.
  if (plans.length > 0) {
    database
      .prepare(
        `INSERT INTO identity_counters (name, next) VALUES ('recurrence', :next)
         ON CONFLICT (name) DO UPDATE SET next = max(next, excluded.next)`,
      )
      .run({ next: plans.length + 1 })
  }

  database.exec('PRAGMA foreign_keys = ON')
}

type Row = Record<string, string | number | bigint | null | Uint8Array>

function text(value: Row[string]): string {
  return value === null ? '' : String(value)
}

/**
 * Reads a stored snapshot back as an `Invoice`, dates and all.
 *
 * `JSON.stringify` turns every Temporal value into a string, and `JSON.parse` has no way
 * to know it should turn them back — so a plain round trip returns an object that
 * satisfies nothing but the compiler's willingness to be told `as Invoice`. It reads
 * fine and then throws the first time a caller does arithmetic on a date.
 *
 * Hand-listed rather than inferred from the shape: guessing which strings are dates would
 * eventually promote a customer's name that happened to look like one.
 */
function reviveSnapshot(json: string): Invoice {
  let plain = JSON.parse(json) as Record<string, unknown>
  let day = (value: unknown) => Temporal.PlainDate.from(value as string)
  let maybeDay = (value: unknown) => (value === null || value === undefined ? null : day(value))
  let occurredOn = (value: Record<string, unknown> | null) =>
    value === null ? null : { ...value, on: day(value['on']) }

  return {
    ...plain,
    /* Listed for the same reason the dates are: a snapshot older than the field carries none,
       and `...plain` would leave `undefined` under a type that says otherwise. */
    actKey: (plain['actKey'] as string | null | undefined) ?? null,
    cancelledOn: maybeDay(plain['cancelledOn']),
    dueDate: day(plain['dueDate']),
    history: (plain['history'] as Record<string, unknown>[]).map((event) => ({
      ...event,
      at: Temporal.PlainDateTime.from(event['at'] as string),
    })),
    issueDate: day(plain['issueDate']),
    payments: (plain['payments'] as Record<string, unknown>[]).map((payment) => ({
      ...payment,
      on: day(payment['on']),
    })),
    returnedForCorrection: occurredOn(
      plain['returnedForCorrection'] as Record<string, unknown> | null,
    ),
    sentOn: maybeDay(plain['sentOn']),
    writeOff: occurredOn(plain['writeOff'] as Record<string, unknown> | null),
  } as Invoice
}

/** Null stays null: a history entry about no PDF version has none, not zero. */
function optionalInteger(value: Row[string]): number | null {
  return value === null || value === undefined ? null : integer(value)
}

function optionalText(value: Row[string]): string | null {
  return value === null ? null : String(value)
}

function integer(value: Row[string]): number {
  return Number(value ?? 0)
}

/** For the one column that is not a whole number: a quantity may be 1.5 hours. */
function decimal(value: Row[string]): number {
  return Number(value ?? 0)
}

function date(value: Row[string]): Temporal.PlainDate {
  return Temporal.PlainDate.from(String(value))
}

function optionalDate(value: Row[string]): Temporal.PlainDate | null {
  return value === null ? null : Temporal.PlainDate.from(String(value))
}

function isoDate(value: Temporal.PlainDate | null): string | null {
  return value === null ? null : value.toString()
}

function readSupplier(row: Row, prefix: string): Supplier {
  return {
    accountNumber: text(row[`${prefix}account_number`]),
    city: text(row[`${prefix}city`]),
    email: text(row[`${prefix}email`]),
    iban: text(row[`${prefix}iban`]),
    ico: text(row[`${prefix}ico`]),
    name: text(row[`${prefix}name`]),
    registration: text(row[`${prefix}registration`]),
    street: text(row[`${prefix}street`]),
    web: text(row[`${prefix}web`]),
    zip: text(row[`${prefix}zip`]),
  }
}

function writeSupplier(supplier: Supplier, prefix: string): Row {
  return {
    [`${prefix}account_number`]: supplier.accountNumber,
    [`${prefix}city`]: supplier.city,
    [`${prefix}email`]: supplier.email,
    [`${prefix}iban`]: supplier.iban,
    [`${prefix}ico`]: supplier.ico,
    [`${prefix}name`]: supplier.name,
    [`${prefix}registration`]: supplier.registration,
    [`${prefix}street`]: supplier.street,
    [`${prefix}web`]: supplier.web,
    [`${prefix}zip`]: supplier.zip,
  }
}

/**
 * The unit code list, out of the JSON text the column holds.
 *
 * Defensive rather than trusting: the column is text and nothing in SQLite checks
 * that it parses. A row written by hand, or by a version of this app that stored
 * something else, falls back to the defaults instead of taking the settings screen
 * down with it — a broken code list must not be able to make the app unopenable.
 */
function readUnitsColumn(value: Row[string]): string[] {
  if (typeof value !== 'string' || value === '') return [...DEFAULT_UNITS]

  try {
    let parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return [...DEFAULT_UNITS]

    let units = readUnits(parsed.filter((entry) => typeof entry === 'string'))
    return units.length === 0 ? [...DEFAULT_UNITS] : units
  } catch {
    return [...DEFAULT_UNITS]
  }
}

function readSignature(key: Row[string], fileName: Row[string]): SignatureImage | null {
  return key === null ? null : { fileName: text(fileName), key: String(key) }
}

/**
 * The address `issuing_parties` is keyed by.
 *
 * An ordered array rather than the object, because `JSON.stringify` of an object
 * depends on key insertion order — two identical parties built by different code
 * paths would otherwise hash differently and store two rows that print the same
 * document.
 */
function hashIssuer(issuer: IssuingParty): string {
  let { supplier } = issuer
  let parts = [
    issuer.footer,
    // In the hash, not merely stored: two parties that print differently must not collide
    // onto one row, and this one decides whether a QR code is printed.
    issuer.qrOnInvoice,
    issuer.vatNote,
    issuer.signature?.key ?? null,
    issuer.signature?.fileName ?? null,
    supplier.accountNumber,
    supplier.city,
    supplier.email,
    supplier.iban,
    supplier.ico,
    supplier.name,
    supplier.registration,
    supplier.street,
    supplier.web,
    supplier.zip,
  ]

  return createHash('sha256').update(JSON.stringify(parts)).digest('hex')
}

export function createSqliteInvoiceRepository(
  database: DatabaseSync,
  seed: RepositoryState | null = createSeedState(),
): InvoiceRepository {
  /**
   * Runs `work` as one all-or-nothing unit.
   *
   * `IMMEDIATE` rather than the default deferred begin: it takes the write lock up
   * front, so two overlapping issues queue instead of one discovering halfway through
   * that it cannot upgrade and having to be retried. Nothing inside awaits, so the
   * section really is exclusive.
   */
  function transaction<T>(work: () => T): T {
    database.exec('BEGIN IMMEDIATE')

    try {
      let result = work()
      database.exec('COMMIT')
      return result
    } catch (error) {
      database.exec('ROLLBACK')
      throw error
    }
  }

  function readAccountRow(row: Row): Account {
    return {
      displayName: text(row['display_name']),
      email: text(row['email']),
      id: text(row['id']),
      issuerLabel: readIssuerLabel(text(row['issuer_label'])),
      signature: readSignature(row['signature_key'], row['signature_file_name']),
    }
  }

  function findAccount(id: AccountId): Account | null {
    let row = database.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as Row | undefined
    return row === undefined ? null : readAccountRow(row)
  }

  function requireAccount(id: AccountId): Account {
    let account = findAccount(id)
    if (account === null) throw repositoryError('Účet neexistuje.')

    return account
  }

  /**
   * What a document this account issues is stamped with.
   *
   * One read for all three, because they are one person's answer: the name it prints, the
   * word that has to agree with it, and the picture beside them. The store reads the last
   * two itself rather than taking them from the caller — neither is a value somebody may
   * hand over on their way past.
   *
   * An account that is not there at all, or has uploaded nothing, issues without a picture
   * and under the plain word: a document is never held up over a missing signature.
   */
  function issuingBy(by: Actor): Issuing {
    let account = findAccount(by.id)

    return {
      actor: by.displayName,
      label: account?.issuerLabel ?? DEFAULT_ISSUER_LABEL,
      name: by.displayName,
      signature: account?.signature ?? null,
    }
  }

  /**
   * The party a draft is stamped with: the association's data, and no signature.
   *
   * A signature says a named person issued this document, and a draft has been issued by
   * nobody — whoever prepared it need not be whoever presses the button. `applyIssue` adds
   * it at the one moment the answer exists.
   */
  function draftIssuer(): IssuingParty {
    return toIssuingParty(readSettings(), null)
  }

  function readSettings(): Settings {
    let row = database.prepare('SELECT * FROM settings WHERE id = 1').get() as Row | undefined
    if (row === undefined) throw new Error('Settings row is missing — the schema was not seeded.')

    return {
      invoice: {
        dueDays: integer(row['due_days']),
        emailTemplate: text(row['email_template']),
        footer: text(row['footer']),
        // SQLite has no boolean; the column is the 0/1 the schema stores.
        qrOnInvoice: integer(row['qr_on_invoice']) === 1,
        reminderTemplate: text(row['reminder_template']),
        vatNote: text(row['vat_note']),
      },
      signingAccountId: row['signing_account_id'] === null ? null : text(row['signing_account_id']),
      supplier: readSupplier(row, 'supplier_'),
      units: readUnitsColumn(row['units']),
    }
  }

  function writeSettings(settings: Settings): void {
    database
      .prepare(
        `INSERT INTO settings (
           id, due_days, email_template, footer, reminder_template,
           signing_account_id,
           supplier_account_number, supplier_city, supplier_email, supplier_iban,
           supplier_ico, supplier_name, supplier_registration, supplier_street,
           supplier_web, supplier_zip, vat_note, qr_on_invoice, units
         ) VALUES (
           1, :due_days, :email_template, :footer, :reminder_template,
           :signing_account_id,
           :supplier_account_number, :supplier_city, :supplier_email, :supplier_iban,
           :supplier_ico, :supplier_name, :supplier_registration, :supplier_street,
           :supplier_web, :supplier_zip, :vat_note, :qr_on_invoice, :units
         )
         ON CONFLICT (id) DO UPDATE SET
           due_days = excluded.due_days,
           email_template = excluded.email_template,
           footer = excluded.footer,
           reminder_template = excluded.reminder_template,
           signing_account_id = excluded.signing_account_id,
           supplier_account_number = excluded.supplier_account_number,
           supplier_city = excluded.supplier_city,
           supplier_email = excluded.supplier_email,
           supplier_iban = excluded.supplier_iban,
           supplier_ico = excluded.supplier_ico,
           supplier_name = excluded.supplier_name,
           supplier_registration = excluded.supplier_registration,
           supplier_street = excluded.supplier_street,
           supplier_web = excluded.supplier_web,
           supplier_zip = excluded.supplier_zip,
           vat_note = excluded.vat_note,
           qr_on_invoice = excluded.qr_on_invoice,
           units = excluded.units`,
      )
      .run({
        due_days: settings.invoice.dueDays,
        email_template: settings.invoice.emailTemplate,
        footer: settings.invoice.footer,
        reminder_template: settings.invoice.reminderTemplate,
        signing_account_id: settings.signingAccountId,
        qr_on_invoice: settings.invoice.qrOnInvoice ? 1 : 0,
        units: JSON.stringify(readUnits(settings.units)),
        vat_note: settings.invoice.vatNote,
        ...writeSupplier(settings.supplier, 'supplier_'),
      })
  }

  /** Inserts the party if this exact one is not stored yet, and answers its address. */
  function storeIssuer(issuer: IssuingParty): string {
    let hash = hashIssuer(issuer)

    database
      .prepare(
        `INSERT OR IGNORE INTO issuing_parties (
           hash, footer, signature_key, signature_file_name,
           supplier_account_number, supplier_city, supplier_email, supplier_iban,
           supplier_ico, supplier_name, supplier_registration, supplier_street,
           supplier_web, supplier_zip, vat_note, qr_on_invoice
         ) VALUES (
           :hash, :footer, :signature_key, :signature_file_name,
           :supplier_account_number, :supplier_city, :supplier_email, :supplier_iban,
           :supplier_ico, :supplier_name, :supplier_registration, :supplier_street,
           :supplier_web, :supplier_zip, :vat_note, :qr_on_invoice
         )`,
      )
      .run({
        footer: issuer.footer,
        hash,
        qr_on_invoice: issuer.qrOnInvoice ? 1 : 0,
        signature_key: issuer.signature?.key ?? null,
        signature_file_name: issuer.signature?.fileName ?? null,
        vat_note: issuer.vatNote,
        ...writeSupplier(issuer.supplier, 'supplier_'),
      })

    return hash
  }

  /* Blank on a row that predates the columns — a date nobody wrote is not a date. */
  function readAudit(row: Row, prefix: string): CustomerAudit | null {
    let on = text(row[`${prefix}on`])
    if (on === '') return null

    return { by: text(row[`${prefix}by`]), on: Temporal.PlainDate.from(on) }
  }

  function readCustomerRow(row: Row): Customer {
    return {
      archived: integer(row['archived']) === 1,
      ccEmail: text(row['cc_email']),
      city: text(row['city']),
      contactName: text(row['contact_name']),
      created: readAudit(row, 'created_'),
      delivery: readDelivery(text(row['delivery'])),
      dueDays: row['due_days'] === null ? null : integer(row['due_days']),
      email: text(row['email']),
      founder: text(row['founder']),
      identificationNumber: text(row['identification_number']),
      id: text(row['id']),
      name: text(row['name']),
      note: text(row['note']),
      payment: readPayment(text(row['payment'])),
      rounding: readRounding(text(row['rounding'])),
      phone: text(row['phone']),
      street: text(row['street']),
      taxNumber: text(row['tax_number']),
      updated: readAudit(row, 'updated_'),
      zip: text(row['zip']),
    }
  }

  function writeCustomer(customer: Customer): void {
    database
      .prepare(
        `INSERT INTO customers (
           id, archived, cc_email, city, contact_name, created_by, created_on,
           delivery, due_days, email, founder, identification_number, name, note, payment,
           phone, rounding, street, tax_number, updated_by, updated_on, zip
         ) VALUES (
           :id, :archived, :cc_email, :city, :contact_name, :created_by, :created_on,
           :delivery, :due_days, :email, :founder, :identification_number, :name, :note,
           :payment, :phone, :rounding, :street, :tax_number, :updated_by, :updated_on, :zip
         )
         ON CONFLICT (id) DO UPDATE SET
           archived = excluded.archived,
           cc_email = excluded.cc_email,
           city = excluded.city,
           contact_name = excluded.contact_name,
           created_by = excluded.created_by,
           created_on = excluded.created_on,
           delivery = excluded.delivery,
           due_days = excluded.due_days,
           email = excluded.email,
           founder = excluded.founder,
           identification_number = excluded.identification_number,
           name = excluded.name,
           note = excluded.note,
           payment = excluded.payment,
           phone = excluded.phone,
           rounding = excluded.rounding,
           street = excluded.street,
           tax_number = excluded.tax_number,
           updated_by = excluded.updated_by,
           updated_on = excluded.updated_on,
           zip = excluded.zip`,
      )
      .run({
        archived: customer.archived ? 1 : 0,
        cc_email: customer.ccEmail,
        city: customer.city,
        contact_name: customer.contactName,
        created_by: customer.created?.by ?? '',
        created_on: customer.created?.on.toString() ?? '',
        delivery: customer.delivery,
        due_days: customer.dueDays,
        email: customer.email,
        founder: customer.founder,
        identification_number: customer.identificationNumber,
        id: customer.id,
        name: customer.name,
        note: customer.note,
        payment: customer.payment,
        rounding: customer.rounding,
        phone: customer.phone,
        street: customer.street,
        tax_number: customer.taxNumber,
        updated_by: customer.updated?.by ?? '',
        updated_on: customer.updated?.on.toString() ?? '',
        zip: customer.zip,
      })
  }

  /** Which of the three columns spells out the ending is decided by `end_kind`. */
  function readPlanEnd(row: Row): RecurrenceEnd {
    let kind = text(row['end_kind'])
    if (kind === 'after-count') return { count: integer(row['end_count']), kind }
    if (kind === 'on-date') return { kind, on: date(row['end_on']) }

    return { kind: 'when-switched-off' }
  }

  function readPlanRow(row: Row, items: RecurrenceItem[]): RecurrencePlan {
    let endedAt = optionalText(row['ended_at'])
    let pausedAt = optionalText(row['paused_at'])

    return {
      customerId: text(row['customer_id']),
      end: readPlanEnd(row),
      ended:
        endedAt === null
          ? null
          : { at: Temporal.PlainDateTime.from(endedAt), by: text(row['ended_by']) },
      id: text(row['id']),
      issued: integer(row['issued']),
      items,
      lastIssuedOn: optionalDate(row['last_issued_on']),
      name: text(row['name']),
      orderNumber: text(row['order_number']),
      outcome: text(row['outcome']) as RecurrenceOutcome,
      paused:
        pausedAt === null
          ? null
          : { at: Temporal.PlainDateTime.from(pausedAt), by: text(row['paused_by']) },
      period: text(row['period']) as RecurrencePeriod,
      startsOn: date(row['starts_on']),
    }
  }

  function readPlans(condition = '1 = 1', parameters: Row = {}): RecurrencePlan[] {
    let scope = `SELECT id FROM recurrence_plans WHERE ${condition}`

    let items = new Map<RecurrenceId, RecurrenceItem[]>()
    for (let row of database
      .prepare(
        `SELECT * FROM recurrence_items WHERE recurrence_id IN (${scope}) ORDER BY recurrence_id, position`,
      )
      .all(parameters) as unknown as Row[]) {
      let id = text(row['recurrence_id'])
      let bucket = items.get(id) ?? []
      bucket.push({
        description: text(row['description']),
        position: integer(row['position']),
        quantity: decimal(row['quantity']),
        unit: text(row['unit']),
        unitPrice: integer(row['unit_price']),
      })
      items.set(id, bucket)
    }

    return (
      database
        .prepare(`SELECT * FROM recurrence_plans WHERE ${condition}`)
        .all(parameters) as unknown as Row[]
    ).map((row) => readPlanRow(row, items.get(text(row['id'])) ?? []))
  }

  /** Items are replaced wholesale, the way an invoice's are: an edit renumbers them. */
  function writePlan(plan: RecurrencePlan): void {
    database
      .prepare(
        `INSERT INTO recurrence_plans (
           id, customer_id, end_count, end_kind, end_on, ended_at, ended_by, issued,
           last_issued_on, name, order_number, outcome, paused_at, paused_by, period,
           starts_on
         ) VALUES (
           :id, :customer_id, :end_count, :end_kind, :end_on, :ended_at, :ended_by, :issued,
           :last_issued_on, :name, :order_number, :outcome, :paused_at, :paused_by, :period,
           :starts_on
         )
         ON CONFLICT (id) DO UPDATE SET
           end_count = excluded.end_count,
           end_kind = excluded.end_kind,
           end_on = excluded.end_on,
           ended_at = excluded.ended_at,
           ended_by = excluded.ended_by,
           issued = excluded.issued,
           last_issued_on = excluded.last_issued_on,
           name = excluded.name,
           order_number = excluded.order_number,
           outcome = excluded.outcome,
           paused_at = excluded.paused_at,
           paused_by = excluded.paused_by,
           period = excluded.period,
           starts_on = excluded.starts_on`,
      )
      .run({
        customer_id: plan.customerId,
        end_count: plan.end.kind === 'after-count' ? plan.end.count : null,
        end_kind: plan.end.kind,
        end_on: plan.end.kind === 'on-date' ? plan.end.on.toString() : null,
        ended_at: plan.ended === null ? null : plan.ended.at.toString(),
        ended_by: plan.ended === null ? null : plan.ended.by,
        id: plan.id,
        issued: plan.issued,
        last_issued_on: isoDate(plan.lastIssuedOn),
        name: plan.name,
        order_number: plan.orderNumber,
        outcome: plan.outcome,
        paused_at: plan.paused === null ? null : plan.paused.at.toString(),
        paused_by: plan.paused === null ? null : plan.paused.by,
        period: plan.period,
        starts_on: plan.startsOn.toString(),
      })

    database.prepare('DELETE FROM recurrence_items WHERE recurrence_id = ?').run(plan.id)

    let insertItem = database.prepare(
      `INSERT INTO recurrence_items (recurrence_id, position, description, quantity, unit, unit_price)
       VALUES (:recurrence_id, :position, :description, :quantity, :unit, :unit_price)`,
    )
    for (let item of plan.items) {
      insertItem.run({
        description: item.description,
        position: item.position,
        quantity: item.quantity,
        recurrence_id: plan.id,
        unit: item.unit,
        unit_price: item.unitPrice,
      })
    }
  }

  function requirePlan(id: RecurrenceId): RecurrencePlan {
    let plan = readPlans('id = :id', { id })[0]
    if (plan === undefined) throw repositoryError('Takové opakování neexistuje.')
    return plan
  }

  /** The plan equivalent of `transition`: read, apply the rule, store what comes back. */
  function planTransition(
    id: RecurrenceId,
    next: (plan: RecurrencePlan) => RecurrencePlan,
  ): RecurrencePlan {
    return transaction(() => {
      let updated = next(requirePlan(id))
      writePlan(updated)
      return updated
    })
  }

  function readBillingParty(row: Row): BillingParty {
    return {
      city: text(row['customer_city']),
      identificationNumber: text(row['customer_identification_number']),
      name: text(row['customer_name']),
      street: text(row['customer_street']),
      taxNumber: text(row['customer_tax_number']),
      zip: text(row['customer_zip']),
    }
  }

  /**
   * Assembles whole invoices from the five tables that hold them.
   *
   * `condition` is applied once per table rather than per invoice, so listing a year
   * is five queries however many invoices it holds — the N+1 this shape exists to
   * avoid. Ordering is left to `compareByNewest`, which both repositories share.
   */
  function readInvoices(condition: string, parameters: Row): Invoice[] {
    // Aliased `i` so that one `condition` reads the same here as in the outer query.
    let scope = `SELECT i.id FROM invoices i WHERE ${condition}`

    let rows = database
      .prepare(
        `SELECT i.*,
                p.footer AS issuer_footer,
                p.signature_key AS issuer_signature_key,
                p.signature_file_name AS issuer_signature_file_name,
                p.supplier_account_number, p.supplier_city, p.supplier_email,
                p.supplier_iban, p.supplier_ico, p.supplier_name,
                p.supplier_registration, p.supplier_street, p.supplier_web,
                p.supplier_zip,
                p.vat_note AS issuer_vat_note,
                p.qr_on_invoice AS issuer_qr_on_invoice
           FROM invoices i
           JOIN issuing_parties p ON p.hash = i.issuer_hash
          WHERE ${condition}`,
      )
      .all(parameters) as unknown as Row[]

    if (rows.length === 0) return []

    let items = new Map<InvoiceId, InvoiceItem[]>()
    for (let row of database
      .prepare(
        `SELECT * FROM invoice_items WHERE invoice_id IN (${scope}) ORDER BY invoice_id, position`,
      )
      .all(parameters) as unknown as Row[]) {
      let id = text(row['invoice_id'])
      let bucket = items.get(id) ?? []
      bucket.push({
        description: text(row['description']),
        position: integer(row['position']),
        quantity: decimal(row['quantity']),
        total: integer(row['total']),
        unit: text(row['unit']),
        unitPrice: integer(row['unit_price']),
      })
      items.set(id, bucket)
    }

    let payments = new Map<InvoiceId, Payment[]>()
    for (let row of database
      .prepare(`SELECT * FROM payments WHERE invoice_id IN (${scope}) ORDER BY invoice_id, seq`)
      .all(parameters) as unknown as Row[]) {
      let id = text(row['invoice_id'])
      let bucket = payments.get(id) ?? []
      bucket.push({
        actKey: optionalText(row['act_key']),
        amount: integer(row['amount']),
        confirmed: integer(row['confirmed']) === 1,
        id: text(row['id']),
        method: text(row['method']) as PaymentMethod,
        on: date(row['paid_on']),
      })
      payments.set(id, bucket)
    }

    let history = new Map<InvoiceId, InvoiceEvent[]>()
    for (let row of database
      .prepare(
        `SELECT * FROM invoice_events WHERE invoice_id IN (${scope}) ORDER BY invoice_id, seq`,
      )
      .all(parameters) as unknown as Row[]) {
      let id = text(row['invoice_id'])
      let bucket = history.get(id) ?? []
      bucket.push({
        amount: optionalInteger(row['amount']),
        at: Temporal.PlainDateTime.from(text(row['at'])),
        by: text(row['by']),
        channel: optionalText(row['channel']) as SendChannel | null,
        detail: text(row['detail']),
        kind: text(row['kind']) as InvoiceEventKind,
        occurredOn: optionalDate(row['occurred_on']),
        versionNumber: optionalInteger(row['version']),
      })
      history.set(id, bucket)
    }

    let versions = new Map<InvoiceId, DocumentVersion[]>()
    for (let row of database
      .prepare(
        `SELECT * FROM document_versions WHERE invoice_id IN (${scope}) ORDER BY invoice_id, version`,
      )
      .all(parameters) as unknown as Row[]) {
      let id = text(row['invoice_id'])
      let bucket = versions.get(id) ?? []
      bucket.push({
        createdAt: Temporal.PlainDateTime.from(text(row['created_at'])),
        createdBy: text(row['created_by']),
        fileId: text(row['file_id']),
        /* Optional, so a version filed before the render reported either reads as null
           rather than as a file called nothing that is nought bytes long. */
        fileName: optionalText(row['file_name']),
        fileUrl: text(row['file_url']),
        id: text(row['id']),
        invoiceId: id,
        sha256: text(row['sha256']),
        sizeBytes: optionalInteger(row['size_bytes']),
        snapshot: reviveSnapshot(text(row['snapshot'])),
        versionNumber: integer(row['version']),
      })
      versions.set(id, bucket)
    }

    return rows.map((row) => {
      let id = text(row['id'])
      let returnedOn = optionalDate(row['returned_on'])
      let undeliveredAt = optionalText(row['undelivered_at'])
      let writeOffOn = optionalDate(row['write_off_on'])
      let refundedOn = optionalDate(row['refunded_on'])
      let correctsId = optionalText(row['corrects_id'])

      return {
        actKey: optionalText(row['act_key']),
        cancelledOn: optionalDate(row['cancelled_on']),
        corrects:
          correctsId === null ? null : { id: correctsId, number: text(row['corrects_number']) },
        customer: readBillingParty(row),
        customerId: optionalText(row['customer_id']),
        deliveryEmail: text(row['delivery_email']),
        dueDate: date(row['due_date']),
        history: history.get(id) ?? [],
        id,
        internalNote: text(row['internal_note']),
        issueDate: date(row['issue_date']),
        issuedBy: text(row['issued_by']),
        issuer: {
          footer: text(row['issuer_footer']),
          qrOnInvoice: integer(row['issuer_qr_on_invoice']) === 1,
          signature: readSignature(row['issuer_signature_key'], row['issuer_signature_file_name']),
          supplier: readSupplier(row, 'supplier_'),
          vatNote: text(row['issuer_vat_note']),
        },
        issuerLabel: readIssuerLabel(text(row['issuer_label'])),
        items: items.get(id) ?? [],
        note: text(row['note']),
        orderNumber: text(row['order_number']),
        delivery: readInvoiceDelivery(text(row['delivery'])),
        payment: readInvoicePayment(text(row['payment'])),
        rounding: readRounding(text(row['rounding'])),
        number: optionalText(row['number']),
        payments: payments.get(id) ?? [],
        printedOn: optionalDate(row['printed_on']),
        recurrenceId: optionalText(row['recurrence_id']),
        reminders: integer(row['reminders']),
        replacesNumber: optionalText(row['replaces_number']),
        returnedForCorrection:
          returnedOn === null
            ? null
            : {
                actKey: optionalText(row['returned_key']),
                on: returnedOn,
                reason: text(row['returned_reason']),
              },
        sentOn: optionalDate(row['sent_on']),
        sentVia: optionalText(row['sent_via']) as SendChannel | null,
        series: text(row['series']) as DocumentSeries,
        status: text(row['status']) as InvoiceStatus,
        total: integer(row['total']),
        undelivered:
          undeliveredAt === null
            ? null
            : {
                at: Temporal.PlainDateTime.from(undeliveredAt),
                reason: text(row['undelivered_reason']),
              },
        versions: versions.get(id) ?? [],
        refund:
          refundedOn === null
            ? null
            : { actKey: optionalText(row['refund_act_key']), on: refundedOn },
        writeOff:
          writeOffOn === null
            ? null
            : {
                actKey: optionalText(row['write_off_key']),
                on: writeOffOn,
                reason: text(row['write_off_reason']),
              },
      }
    })
  }

  function readInvoice(id: InvoiceId): Invoice | null {
    return readInvoices('i.id = :id', { id })[0] ?? null
  }

  /**
   * Writes an invoice and its children.
   *
   * Items and payments are replaced wholesale, because both are sets the model
   * rewrites — an edit renumbers the lines, and reversing a payment drops them all.
   * The history is only ever appended to, matching what the domain does to it: rows
   * already written are never touched, so the panel's claim that it is append-only
   * is true of the file and not only of the code that writes it.
   */
  function persistInvoice(invoice: Invoice): void {
    let hash = storeIssuer(invoice.issuer)

    database
      .prepare(
        `INSERT INTO invoices (
           id, act_key, cancelled_on, corrects_id, corrects_number,
           customer_city, customer_identification_number, customer_id, customer_name,
           customer_street, customer_tax_number, customer_zip,
           delivery_email, due_date, internal_note,
           issue_date, issued_by, issuer_hash, issuer_label, note, number, order_number,
           recurrence_id, reminders,
           replaces_number, returned_key, returned_on, returned_reason, sent_on, sent_via,
           undelivered_at, undelivered_reason,
           delivery, payment, printed_on,
           refund_act_key, refunded_on, rounding, series, status, total, write_off_key,
           write_off_on, write_off_reason
         ) VALUES (
           :id, :act_key, :cancelled_on, :corrects_id, :corrects_number,
           :customer_city, :customer_identification_number, :customer_id, :customer_name,
           :customer_street, :customer_tax_number, :customer_zip,
           :delivery_email, :due_date, :internal_note,
           :issue_date, :issued_by, :issuer_hash, :issuer_label, :note, :number, :order_number,
           :recurrence_id, :reminders,
           :replaces_number, :returned_key, :returned_on, :returned_reason, :sent_on, :sent_via,
           :undelivered_at, :undelivered_reason,
           :delivery, :payment, :printed_on,
           :refund_act_key, :refunded_on, :rounding, :series, :status, :total, :write_off_key,
           :write_off_on, :write_off_reason
         )
         ON CONFLICT (id) DO UPDATE SET
           act_key = excluded.act_key,
           cancelled_on = excluded.cancelled_on,
           corrects_id = excluded.corrects_id,
           corrects_number = excluded.corrects_number,
           customer_city = excluded.customer_city,
           customer_identification_number = excluded.customer_identification_number,
           customer_id = excluded.customer_id,
           customer_name = excluded.customer_name,
           customer_street = excluded.customer_street,
           customer_tax_number = excluded.customer_tax_number,
           customer_zip = excluded.customer_zip,
           delivery_email = excluded.delivery_email,
           due_date = excluded.due_date,
           internal_note = excluded.internal_note,
           issue_date = excluded.issue_date,
           issued_by = excluded.issued_by,
           issuer_hash = excluded.issuer_hash,
           issuer_label = excluded.issuer_label,
           note = excluded.note,
           number = excluded.number,
           order_number = excluded.order_number,
           reminders = excluded.reminders,
           replaces_number = excluded.replaces_number,
           returned_key = excluded.returned_key,
           returned_on = excluded.returned_on,
           returned_reason = excluded.returned_reason,
           sent_on = excluded.sent_on,
           sent_via = excluded.sent_via,
           undelivered_at = excluded.undelivered_at,
           undelivered_reason = excluded.undelivered_reason,
           delivery = excluded.delivery,
           payment = excluded.payment,
           printed_on = excluded.printed_on,
           rounding = excluded.rounding,
           series = excluded.series,
           status = excluded.status,
           total = excluded.total,
           refund_act_key = excluded.refund_act_key,
           refunded_on = excluded.refunded_on,
           write_off_key = excluded.write_off_key,
           write_off_on = excluded.write_off_on,
           write_off_reason = excluded.write_off_reason`,
      )
      .run({
        act_key: invoice.actKey,
        cancelled_on: isoDate(invoice.cancelledOn),
        corrects_id: invoice.corrects?.id ?? null,
        corrects_number: invoice.corrects?.number ?? null,
        customer_city: invoice.customer.city,
        customer_identification_number: invoice.customer.identificationNumber,
        customer_id: invoice.customerId,
        customer_name: invoice.customer.name,
        customer_street: invoice.customer.street,
        customer_tax_number: invoice.customer.taxNumber,
        customer_zip: invoice.customer.zip,
        delivery: invoice.delivery,
        delivery_email: invoice.deliveryEmail,
        due_date: invoice.dueDate.toString(),
        id: invoice.id,
        internal_note: invoice.internalNote,
        issue_date: invoice.issueDate.toString(),
        issued_by: invoice.issuedBy,
        issuer_hash: hash,
        issuer_label: invoice.issuerLabel,
        note: invoice.note,
        number: invoice.number,
        order_number: invoice.orderNumber,
        payment: invoice.payment,
        printed_on: isoDate(invoice.printedOn),
        rounding: invoice.rounding,
        recurrence_id: invoice.recurrenceId,
        reminders: invoice.reminders,
        replaces_number: invoice.replacesNumber,
        returned_key: invoice.returnedForCorrection?.actKey ?? null,
        returned_on: isoDate(invoice.returnedForCorrection?.on ?? null),
        returned_reason: invoice.returnedForCorrection?.reason ?? null,
        sent_on: isoDate(invoice.sentOn),
        sent_via: invoice.sentVia,
        undelivered_at: invoice.undelivered?.at.toString() ?? null,
        undelivered_reason: invoice.undelivered?.reason ?? null,
        series: invoice.series,
        status: invoice.status,
        total: invoice.total,
        refund_act_key: invoice.refund?.actKey ?? null,
        refunded_on: isoDate(invoice.refund?.on ?? null),
        write_off_key: invoice.writeOff?.actKey ?? null,
        write_off_on: isoDate(invoice.writeOff?.on ?? null),
        write_off_reason: invoice.writeOff?.reason ?? null,
      })

    database.prepare('DELETE FROM invoice_items WHERE invoice_id = ?').run(invoice.id)
    let insertItem = database.prepare(
      `INSERT INTO invoice_items (invoice_id, position, description, quantity, total, unit, unit_price)
       VALUES (:invoice_id, :position, :description, :quantity, :total, :unit, :unit_price)`,
    )
    for (let item of invoice.items) {
      insertItem.run({
        description: item.description,
        invoice_id: invoice.id,
        position: item.position,
        quantity: item.quantity,
        total: item.total,
        unit: item.unit,
        unit_price: item.unitPrice,
      })
    }

    database.prepare('DELETE FROM payments WHERE invoice_id = ?').run(invoice.id)
    let insertPayment = database.prepare(
      `INSERT INTO payments (id, invoice_id, act_key, amount, confirmed, method, paid_on, seq)
       VALUES (:id, :invoice_id, :act_key, :amount, :confirmed, :method, :paid_on, :seq)`,
    )
    invoice.payments.forEach((payment, index) => {
      insertPayment.run({
        act_key: payment.actKey,
        amount: payment.amount,
        confirmed: payment.confirmed ? 1 : 0,
        id: payment.id,
        invoice_id: invoice.id,
        method: payment.method,
        paid_on: payment.on.toString(),
        seq: index,
      })
    })

    /*
     * Insert-only, and OR IGNORE so re-storing an invoice does not fight the UNIQUE on
     * (invoice_id, version). Nothing updates a row: the bytes it describes are already on
     * Drive and already in somebody's hands.
     */
    let insertVersion = database.prepare(
      `INSERT OR IGNORE INTO document_versions
         (id, invoice_id, created_at, created_by, file_id, file_name, file_url, sha256, size_bytes, snapshot, version)
       VALUES (:id, :invoice_id, :created_at, :created_by, :file_id, :file_name, :file_url, :sha256, :size_bytes, :snapshot, :version)`,
    )
    for (let documentVersion of invoice.versions) {
      insertVersion.run({
        created_at: documentVersion.createdAt.toString(),
        created_by: documentVersion.createdBy,
        file_id: documentVersion.fileId,
        file_name: documentVersion.fileName,
        file_url: documentVersion.fileUrl,
        id: documentVersion.id,
        invoice_id: invoice.id,
        sha256: documentVersion.sha256,
        size_bytes: documentVersion.sizeBytes,
        snapshot: JSON.stringify(documentVersion.snapshot),
        version: documentVersion.versionNumber,
      })
    }

    let stored = integer(
      (
        database
          .prepare('SELECT COUNT(*) AS count FROM invoice_events WHERE invoice_id = ?')
          .get(invoice.id) as Row
      )['count'],
    )
    let insertEvent = database.prepare(
      `INSERT INTO invoice_events
         (invoice_id, seq, at, by, amount, channel, detail, kind, occurred_on, version)
       VALUES
         (:invoice_id, :seq, :at, :by, :amount, :channel, :detail, :kind, :occurred_on, :version)`,
    )
    invoice.history.slice(stored).forEach((event, offset) => {
      insertEvent.run({
        amount: event.amount,
        at: event.at.toString(),
        by: event.by,
        channel: event.channel,
        detail: event.detail,
        invoice_id: invoice.id,
        kind: event.kind,
        occurred_on: isoDate(event.occurredOn),
        seq: stored + offset,
        version: event.versionNumber,
      })
    })
  }

  /** Mints `i7`, `c3`, `p12` — the same scheme the in-memory store uses. */
  function nextIdentity(name: string, prefix: string): string {
    let row = database.prepare('SELECT next FROM identity_counters WHERE name = ?').get(name) as
      | Row
      | undefined
    let next = row === undefined ? 1 : integer(row['next'])

    database
      .prepare(
        `INSERT INTO identity_counters (name, next) VALUES (:name, :next)
         ON CONFLICT (name) DO UPDATE SET next = excluded.next`,
      )
      .run({ name, next: next + 1 })

    return `${prefix}${next}`
  }

  function setIdentity(name: string, next: number): void {
    database
      .prepare(
        `INSERT INTO identity_counters (name, next) VALUES (:name, :next)
         ON CONFLICT (name) DO UPDATE SET next = max(identity_counters.next, excluded.next)`,
      )
      .run({ name, next })
  }

  function readLedger(): NumberLedger {
    let rows = database.prepare('SELECT * FROM number_ledger').all() as unknown as Row[]

    return createNumberLedger(
      rows.map((row) => [
        ledgerKey(text(row['series']) as DocumentSeries, integer(row['year'])),
        integer(row['sequence']),
      ]),
    )
  }

  /** Only ever raises a mark, mirroring `reconcileNumberLedger`. */
  function writeLedgerMark(series: DocumentSeries, year: number, sequence: number): void {
    database
      .prepare(
        `INSERT INTO number_ledger (series, year, sequence) VALUES (:series, :year, :sequence)
         ON CONFLICT (series, year) DO UPDATE SET sequence = max(number_ledger.sequence, excluded.sequence)`,
      )
      .run({ sequence, series, year })
  }

  /**
   * Allocates the next number of a series and records the mark in the same
   * transaction the caller is already holding.
   */
  function allocate(series: DocumentSeries, year: number): string {
    let allocation = allocateDocumentNumber(readLedger(), series, year)
    writeLedgerMark(series, year, allocation.ledger.get(ledgerKey(series, year))!)
    return allocation.number
  }

  function requireInvoice(id: InvoiceId): Invoice {
    let invoice = readInvoice(id)
    if (invoice === null) throw repositoryError('Faktura neexistuje.')
    return invoice
  }

  /** Reads, applies a transition, stores what comes back — all under one lock. */
  function transition(id: InvoiceId, next: (invoice: Invoice) => Invoice): Invoice {
    return transaction(() => {
      let updated = next(requireInvoice(id))
      persistInvoice(updated)
      return updated
    })
  }

  /*
   * Seeding, and the reconciliation that follows it.
   *
   * The seed is applied only to a database that has never held an invoice, so
   * restarting the app against an existing file changes nothing. The ledger is then
   * reconciled against the numbers actually present — the same belt-and-braces the
   * in-memory store does, and here it also covers a file restored from a backup.
   */
  transaction(() => {
    let empty =
      integer(
        (database.prepare('SELECT COUNT(*) AS count FROM invoices').get() as Row)['count'],
      ) === 0 &&
      integer(
        (database.prepare('SELECT COUNT(*) AS count FROM customers').get() as Row)['count'],
      ) === 0 &&
      database.prepare('SELECT id FROM settings WHERE id = 1').get() === undefined

    if (empty && seed !== null) {
      writeSettings(seed.settings)

      for (let customer of seed.customers) writeCustomer(customer)
      for (let invoice of seed.invoices) persistInvoice(invoice)
      // After the customers: the plan's key is a foreign key into them.
      for (let plan of seed.recurrences) writePlan(plan)

      for (let [key, sequence] of seed.ledger) {
        let [series, year] = key.split(':')
        writeLedgerMark(series as DocumentSeries, Number(year), sequence)
      }

      setIdentity('invoice', seed.invoices.length + 1)
      setIdentity('customer', seed.customers.length + 1)
      // The fixture's rules carry ids of their own (`r1`, `r2`), so the counter has to
      // clear them. Left at 1, the first rule anybody writes in the app is minted `r1` and
      // lands on top of one that was already there.
      setIdentity('recurrence', seed.recurrences.length + 1)
      setIdentity(
        'payment',
        seed.invoices.reduce((count, invoice) => count + invoice.payments.length, 0) + 1,
      )
    } else if (empty) {
      /*
       * A production file: the first versions of what the association writes once — the
       * e-mail templates, the VAT note, the units — but not who it is. The fixture's IČO,
       * address and IBAN would satisfy the check that refuses an invoice without an IBAN or a
       * name, and the first real invoice would send a customer to pay a fictional account.
       * The footer goes too: it is a sentence the association never wrote, printed on paper.
       */
      let defaults = createSeedSettings()
      writeSettings({
        ...defaults,
        invoice: { ...defaults.invoice, footer: '' },
        supplier: {
          accountNumber: '',
          city: '',
          email: '',
          iban: '',
          ico: '',
          name: '',
          registration: '',
          street: '',
          web: '',
          zip: '',
        },
      })
    }

    let numbers = (
      database
        .prepare('SELECT number FROM invoices WHERE number IS NOT NULL')
        .all() as unknown as Row[]
    ).map((row) => text(row['number']))

    for (let [key, sequence] of reconcileNumberLedger(readLedger(), numbers)) {
      let [series, year] = key.split(':')
      writeLedgerMark(series as DocumentSeries, Number(year), sequence)
    }
  })

  return {
    async cancelInvoice(id, by) {
      return transition(id, (invoice) => applyCancel(invoice, by))
    },

    async createCustomer(draft, by) {
      return transaction(() => {
        let stamp = { by, on: today() }
        let customer: Customer = {
          ...draft,
          archived: false,
          // Both stamped at creation, so *Změněno* never reads as "never touched" on a
          // record that plainly was — somebody typed it.
          created: stamp,
          id: nextIdentity('customer', 'c'),
          updated: stamp,
        }
        writeCustomer(customer)
        return customer
      })
    },

    async createDraft(draft, by) {
      return transaction(() => {
        let invoice = buildDraft(draft, by, nextIdentity('invoice', 'i'), draftIssuer())
        persistInvoice(invoice)
        return invoice
      })
    },

    async deleteDraft(id) {
      transaction(() => {
        let invoice = requireInvoice(id)
        assertDeletable(invoice)
        // Items and history go with it, by `ON DELETE CASCADE`.
        database.prepare('DELETE FROM invoices WHERE id = ?').run(id)
      })
    },

    async duplicateInvoice(id, by) {
      return transaction(() => {
        // Fresh from the settings, not copied from the original: duplicating is new
        // work, which is the same reasoning the number and the dates get.
        let copy = buildDuplicate(
          requireInvoice(id),
          by,
          nextIdentity('invoice', 'i'),
          draftIssuer(),
        )
        persistInvoice(copy)
        return copy
      })
    },

    async getAccount(id) {
      return findAccount(id)
    },

    async getCustomer(id) {
      let row = database.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Row | undefined
      return row === undefined ? null : readCustomerRow(row)
    },

    async getInvoice(id) {
      return readInvoice(id)
    },

    async getSettings() {
      return readSettings()
    },

    async issueInvoice(id, by) {
      return transaction(() => {
        let invoice = requireInvoice(id)
        assertIssuable(invoice, readSettings())

        // Allocating and storing under one lock is what the mutex stood in for. The
        // `UNIQUE` on `invoices.number` is the second line: even a bug here cannot
        // put the same number on two documents.
        let updated = applyIssue(
          invoice,
          issuingBy(by),
          allocate('invoice', invoice.issueDate.year),
        )
        persistInvoice(updated)
        return updated
      })
    },

    async issueCorrection(id, correction, by) {
      return transaction(() => {
        /* Ahead of the state guards, as the three acts that carry a key are: the first press
           already spent a number, so the second one is owed that document rather than a
           refusal. The key is looked up across the table — `invoices_by_act_key` — because the
           document the press made is a row of its own rather than a field on the original. */
        if (correction.actKey !== null) {
          let [already] = readInvoices('i.act_key = :key', { key: correction.actKey })
          if (already !== undefined) return already
        }

        let invoice = requireInvoice(id)
        assertCorrectable(invoice, correction)

        let document = buildCorrection(
          invoice,
          correction,
          issuingBy(by),
          nextIdentity('invoice', 'i'),
          allocate('correction', correction.issueDate.year),
        )
        persistInvoice(document)
        return document
      })
    },

    async listAccounts() {
      return (database.prepare('SELECT * FROM accounts').all() as unknown as Row[])
        .map(readAccountRow)
        .sort((left, right) => left.displayName.localeCompare(right.displayName, 'cs'))
    },

    async listCustomers() {
      return (
        database.prepare('SELECT * FROM customers WHERE archived = 0').all() as unknown as Row[]
      )
        .map(readCustomerRow)
        .sort((left, right) => left.name.localeCompare(right.name, 'cs'))
    },

    async listCustomerSummaries(year, reference) {
      let invoices = readInvoices('i.customer_id IS NOT NULL', {})
      let byCustomer = new Map<CustomerId, Invoice[]>()
      for (let invoice of invoices) {
        let bucket = byCustomer.get(invoice.customerId!) ?? []
        bucket.push(invoice)
        byCustomer.set(invoice.customerId!, bucket)
      }

      return (database.prepare('SELECT * FROM customers').all() as unknown as Row[])
        .map(readCustomerRow)
        .map((customer) =>
          summariseCustomer(customer, byCustomer.get(customer.id) ?? [], year, reference),
        )
        .sort((left, right) => {
          // Debt first, largest first — the list exists to answer "who owes us".
          if (left.outstanding !== right.outstanding) return right.outstanding - left.outstanding
          return left.customer.name.localeCompare(right.customer.name, 'cs')
        })
    },

    async listInvoices(year) {
      return readInvoices('i.issue_year = :year', { year }).sort(compareByNewest)
    },

    async listInvoicesPaidBetween(from, to) {
      // ISO text, so `BETWEEN` compares the days in order.
      return readInvoices(
        'i.id IN (SELECT invoice_id FROM payments WHERE paid_on BETWEEN :from AND :to)',
        { from: from.toString(), to: to.toString() },
      ).sort(compareByNewest)
    },

    async listCorrectionsFor(ids) {
      if (ids.length === 0) return []
      /* One named parameter per id: `node:sqlite` binds no arrays, and splicing the ids into the
         text would be the one query here that is not parameterised. */
      let parameters: Row = Object.fromEntries(ids.map((id, index) => [`id${index}`, id]))
      let names = ids.map((_, index) => `:id${index}`).join(', ')
      return readInvoices(`i.corrects_id IN (${names})`, parameters).sort(compareByNewest)
    },

    async listInvoicesForCustomer(id) {
      return readInvoices('i.customer_id = :id', { id }).sort(compareByNewest)
    },

    async listYears() {
      let years = new Set(
        (
          database.prepare('SELECT DISTINCT issue_year FROM invoices').all() as unknown as Row[]
        ).map((row) => integer(row['issue_year'])),
      )
      // The current year is always offered, even before it has any invoices —
      // otherwise the filter would have no way to reach a brand new year.
      years.add(today().year)
      return [...years].sort((left, right) => right - left)
    },

    async recordPayment(id, payment, by) {
      return transition(id, (invoice) =>
        applyPayment(invoice, payment, by, nextIdentity('payment', 'p')),
      )
    },

    async removePayments(id, by) {
      return transition(id, (invoice) => applyPaymentReversal(invoice, by))
    },

    async updatePayment(id, paymentId, payment, by) {
      return transition(id, (invoice) => applyPaymentUpdate(invoice, paymentId, payment, by))
    },

    async removePayment(id, paymentId, by) {
      return transition(id, (invoice) => applyPaymentRemoval(invoice, paymentId, by))
    },

    async recordReminder(id, reminded, by) {
      return transition(id, (invoice) => applyReminder(invoice, reminded, by))
    },

    async recordDocumentVersion(id, draft, by) {
      return transition(id, (invoice) => applyDocumentVersion(invoice, draft, by))
    },

    async refileDocument(id, draft, by) {
      return transition(id, (invoice) => applyRefiledDocument(invoice, draft, by))
    },

    async changeDeliveryAddress(id, address, by) {
      return transition(id, (invoice) => applyDeliveryAddress(invoice, address, by))
    },

    async recordUndelivered(id, bounce) {
      return transition(id, (invoice) => applyUndelivered(invoice, bounce))
    },

    async recordPrinted(id, on) {
      return transition(id, (invoice) => applyPrinted(invoice, on))
    },

    async recordSent(id, sent, by) {
      return transition(id, (invoice) => applySend(invoice, sent, by))
    },

    async getRecurrencePlan(id) {
      return readPlans('id = :id', { id })[0] ?? null
    },

    async listCustomerRecurrencePlans(id) {
      return readPlans('customer_id = :id', { id }).sort((left, right) =>
        left.name.localeCompare(right.name, 'cs'),
      )
    },

    async listRecurrencePlans() {
      let names = new Map(
        (database.prepare('SELECT id, name FROM customers').all() as unknown as Row[]).map(
          (row) => [text(row['id']), text(row['name'])],
        ),
      )

      return readPlans().sort((left, right) =>
        (names.get(left.customerId) ?? '').localeCompare(names.get(right.customerId) ?? '', 'cs'),
      )
    },

    async createRecurrencePlan(id, draft) {
      return transaction(() => {
        let row = database.prepare('SELECT id FROM customers WHERE id = ?').get(id) as
          | Row
          | undefined
        if (row === undefined) throw repositoryError('Odběratel neexistuje.')

        let plan = buildRecurrencePlan(id, nextIdentity('recurrence', 'r'), draft)
        writePlan(plan)
        return plan
      })
    },

    async updateRecurrencePlan(id, draft) {
      return planTransition(id, (plan) => applyRecurrencePlanEdit(plan, draft))
    },

    async deleteCustomer(id) {
      transaction(() => {
        let row = database.prepare('SELECT id FROM customers WHERE id = ?').get(id) as
          | Row
          | undefined
        if (row === undefined) throw repositoryError('Odběratel neexistuje.')

        let billed = integer(
          (
            database
              .prepare('SELECT count(*) AS n FROM invoices WHERE customer_id = ?')
              .get(id) as Row
          )['n'],
        )
        let ruled = integer(
          (
            database
              .prepare('SELECT count(*) AS n FROM recurrence_plans WHERE customer_id = ?')
              .get(id) as Row
          )['n'],
        )
        if (!isDeletable(billed, ruled)) {
          throw repositoryError(
            'Odběratel má faktury nebo pravidla — smazat nejde, ale můžete ho archivovat.',
          )
        }

        database.prepare('DELETE FROM customers WHERE id = ?').run(id)
      })
    },

    async deleteRecurrencePlan(id) {
      transaction(() => {
        let plan = requirePlan(id)
        if (plan.issued > 0) {
          throw repositoryError(
            'Opakování už vystavilo faktury — smazat nejde, ale můžete ho ukončit.',
          )
        }
        // The items go with it through ON DELETE CASCADE.
        database.prepare('DELETE FROM recurrence_plans WHERE id = ?').run(id)
      })
    },

    async pauseRecurrence(id, by) {
      return planTransition(id, (plan) => applyRecurrencePause(plan, by))
    },

    async resumeRecurrence(id) {
      return planTransition(id, applyRecurrenceResume)
    },

    async endRecurrence(id, by) {
      return planTransition(id, (plan) => applyRecurrenceEnd(plan, by))
    },

    async runDueRecurrences(on) {
      // One transaction over the whole tick, for the reason `issueInvoice` takes one:
      // the issued outcome spends numbers, and a tick can spend several in a pass.
      return transaction(() => {
        let created: Invoice[] = []
        let settings = readSettings()
        /* Za spolek podepisuje, read once for the whole tick: the appointment cannot change
           halfway through a pass, and every invoice in it is written by the same nobody. */
        let signer =
          settings.signingAccountId === null ? null : findAccount(settings.signingAccountId)
        /* Nobody appointed is nobody named: the document prints no signature strip at all
           rather than our word for a machine (`Doklad 6e`). The tick issues anyway — an
           unsigned invoice is the lesser failure — and the history keeps `SCHEDULER`. */
        let issuedBy = signer?.displayName ?? ''

        for (let plan of readPlans()) {
          let dueOn = dueIssueDate(plan, on)
          if (dueOn === null) continue

          let customerRow = database
            .prepare('SELECT * FROM customers WHERE id = ?')
            .get(plan.customerId) as Row | undefined
          if (customerRow === undefined) continue

          let customer = readCustomerRow(customerRow)
          // An archived customer is one the association has stopped dealing with, and
          // the design's own words for the state are that they "drop out of the pickers".
          // Writing them an invoice anyway would be the app disagreeing with itself.
          if (customer.archived) continue

          let invoice = applyRecurrenceSource(
            buildDraft(
              buildRecurringDraft(plan, customer, dueOn, settings),
              SCHEDULER,
              nextIdentity('invoice', 'i'),
              draftIssuer(),
            ),
            plan,
          )

          if (recurrenceOutcome(plan, customer) === 'issued') {
            invoice = applyIssue(
              invoice,
              {
                actor: SCHEDULER,
                label: signer?.issuerLabel ?? DEFAULT_ISSUER_LABEL,
                name: issuedBy,
                signature: signer?.signature ?? null,
              },
              allocate('invoice', dueOn.year),
            )
          }

          persistInvoice(invoice)
          // Stamped even when the plan left a draft: the day has been dealt with, and a
          // tick tomorrow must not write a second invoice for it.
          writePlan(applyRecurrenceRun(plan, dueOn))
          created.push(invoice)
        }

        return created
      })
    },

    async countStaleDrafts() {
      let settings = readSettings()
      return readInvoices("i.status = 'draft'", {}).filter((invoice) =>
        issuerDiffers(invoice.issuer, settings),
      ).length
    },

    async restampOpenDrafts() {
      return transaction(() => {
        let settings = readSettings()
        // One party for all of them, because a draft carries no signature: what is copied
        // is entirely the association's, so every stale draft lands on the same address.
        let hash = storeIssuer(draftIssuer())
        let stale = readInvoices("i.status = 'draft'", {}).filter((invoice) =>
          issuerDiffers(invoice.issuer, settings),
        )

        let restamp = database.prepare('UPDATE invoices SET issuer_hash = ? WHERE id = ?')
        for (let invoice of stale) restamp.run(hash, invoice.id)

        return stale.length
      })
    },

    async writeOff(id, writeOff, by) {
      return transition(id, (invoice) => applyWriteOff(invoice, writeOff, by))
    },

    async reverseWriteOff(id, by) {
      return transition(id, (invoice) => applyWriteOffReversal(invoice, by))
    },

    async recordRefund(id, refund, by) {
      return transition(id, (invoice) => applyRefund(invoice, refund, by))
    },

    async returnForCorrection(id, returned, by) {
      return transition(id, (invoice) => applyReturnForCorrection(invoice, returned, by))
    },

    async saveAccountIssuerLabel(id, issuerLabel) {
      database
        .prepare('UPDATE accounts SET issuer_label = :issuerLabel WHERE id = :id')
        .run({ id, issuerLabel })
    },

    async saveAccountSignature(id, signature) {
      database
        .prepare(
          'UPDATE accounts SET signature_key = :key, signature_file_name = :fileName WHERE id = :id',
        )
        .run({ fileName: signature?.fileName ?? null, id, key: signature?.key ?? null })
    },

    async saveSettings(next) {
      return transaction(() => {
        writeSettings(next)
        return readSettings()
      })
    },

    async setCustomerArchived(id, archived, by) {
      return transaction(() => {
        let row = database.prepare('SELECT * FROM customers WHERE id = ?').get(id) as
          | Row
          | undefined
        if (row === undefined) throw repositoryError('Odběratel neexistuje.')

        let updated = { ...readCustomerRow(row), archived }
        writeCustomer(updated)

        // Archiving switches every standing order off with the customer; restoring
        // leaves them off, because turning one back on is somebody's decision to make.
        if (archived) {
          for (let plan of readPlans('customer_id = :id', { id })) {
            writePlan(applyRecurrencePause(plan, by))
          }
        }

        return updated
      })
    },

    async setInternalNote(id, note, by) {
      return transition(id, (invoice) => applyInternalNote(invoice, note, by))
    },

    async updateCustomer(id, draft, by) {
      return transaction(() => {
        let row = database.prepare('SELECT * FROM customers WHERE id = ?').get(id) as
          | Row
          | undefined
        if (row === undefined) throw repositoryError('Odběratel neexistuje.')

        let existing = readCustomerRow(row)
        let customer: Customer = {
          ...draft,
          archived: existing.archived,
          // Kept, not restamped: who created the record is a fact about the past and no
          // edit gets to rewrite it.
          created: existing.created,
          id,
          updated: { by, on: today() },
        }
        writeCustomer(customer)
        return customer
      })
    },

    async updateInvoice(id, draft, by) {
      return transition(id, (invoice) => applyEdit(invoice, draft, by))
    },

    async upsertGoogleAccount(profile, when) {
      return transaction(() => {
        let stamp = when.toString()

        let connected = database
          .prepare(
            'SELECT account_id FROM account_connections WHERE provider = :provider AND provider_id = :providerId',
          )
          .get({ provider: GOOGLE_PROVIDER, providerId: profile.providerId }) as Row | undefined

        /*
         * The subject decides, and nothing else does. An address is not a second way in: an
         * account is only ever written together with its connection, so one cannot predate
         * the other — an address-matching branch could therefore only ever fire for a *new*
         * subject arriving with an address some account already holds, which is a Workspace
         * address reassigned after somebody left. Handing the newcomer that account would
         * hand them its signature and its sign-ins.
         */
        let id =
          connected === undefined ? nextIdentity('account', 'a') : text(connected['account_id'])

        /*
         * Whoever else held this address does not hold it any more, and their row goes.
         *
         * Workspace keeps addresses unique among live accounts, so an address arriving on a
         * different subject is proof it has been reassigned — the old row is then a name and
         * an address that is no longer theirs. Their sessions go with it by cascade, which is
         * right: the person cannot sign in at that address any more either. Without this the
         * `UNIQUE` below raises, the transaction rolls back, and the newcomer is refused at
         * every attempt with nothing in the app able to repair it.
         *
         * **Nothing an issued document needs leaves with the row.** An account is where the
         * data for a *new* document comes from — the signature among it — and every document
         * takes its own copy, which is what `issuing_parties` already holds. So this cannot
         * reach backwards and blank something that has been sent; that separation is why it
         * is safe to delete at all. An appointment to sign for the association is not data a
         * document needs, and `ON DELETE SET NULL` vacates it.
         *
         * It fires for a Workspace account deleted and re-created for the *same* person too,
         * since that also arrives as a new subject on a taken address. They get a fresh
         * account and set their signature again — the documents they issued are untouched.
         */
        database
          .prepare('DELETE FROM accounts WHERE email = :email AND id <> :id')
          .run({ email: profile.email, id })

        database
          .prepare(
            `INSERT INTO accounts (id, created_at, display_name, email, last_seen_at)
             VALUES (:id, :stamp, :displayName, :email, :stamp)
             ON CONFLICT (id) DO UPDATE SET
               display_name = excluded.display_name,
               email = excluded.email,
               last_seen_at = excluded.last_seen_at`,
          )
          .run({ displayName: profile.displayName, email: profile.email, id, stamp })

        database
          .prepare(
            `INSERT INTO account_connections (provider, provider_id, account_id, created_at)
             VALUES (:provider, :providerId, :id, :stamp)
             ON CONFLICT (provider, provider_id) DO UPDATE SET account_id = excluded.account_id`,
          )
          .run({ id, provider: GOOGLE_PROVIDER, providerId: profile.providerId, stamp })

        /* Read back rather than built from the profile: the signature is on the row and
           signing in again must hand it back, not blank it. */
        return requireAccount(id)
      })
    },
  }
}
