import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { type Database, rawSql } from 'remix/data-table'
import { loadMigrations } from 'remix/data-table/migrations/node'
import { describe, it } from 'remix/test'

import { runImport } from '../../scripts/import-invoices/run-import.ts'
import {
  createDrive,
  EDITOR_ACCOUNT,
  EDITOR_NAME,
  sheetCells,
  sheetsOf,
} from '../../scripts/import-invoices/test-sheets.ts'
import { dayOf } from '../domain/dates.ts'
import { MIGRATIONS_DIRECTORY } from './database.server.ts'
import { createSeedState } from './fixtures.server.ts'
import type { InvoiceRepository } from './invoice-repository.ts'
import { AUTHOR, customer, emptyState, issued, plan, rendered } from './test-data.server.ts'
import { openTestStore, TEST_PERSON_ID, TEST_PERSON_NAME } from './test-repository.server.ts'

/*
 * `20261230120000_who_changed_what` links who did something to their row and rebuilds the four tables
 * that say so. Tried on a database as full as the app makes one: the fixtures, the made-up
 * spreadsheet imported among them, and what a person did since.
 */

const MIGRATION = '20261230120000'
const AT = Temporal.Instant.from('2027-02-01T09:30+01:00')

const TABLES = [
  'customers',
  'document_versions',
  'invoice_events',
  'invoice_items',
  'invoices',
  'payments',
  'recurrence_items',
  'recurrence_plans',
]

async function rowsOf(database: Database, query: string): Promise<Record<string, unknown>[]> {
  let { rows = [] } = await database.exec(rawSql(query))
  return rows.map((row) => ({ ...row }))
}

/** Every row of every table the migration rebuilds and of those that hang on them. */
async function contentsOf(database: Database): Promise<Record<string, unknown>> {
  let contents: Record<string, unknown> = {}
  for (let table of TABLES) {
    contents[table] = await rowsOf(
      database,
      `SELECT rowid AS place, * FROM ${table} ORDER BY rowid`,
    )
  }
  return contents
}

/**
 * What the app reads of all of it, whoever did something by the name they had then, without who
 * created and changed a rule, which the schema before has no place for.
 */
async function readBy(repository: InvoiceRepository): Promise<string> {
  let [invoices, customers, plans] = await Promise.all([
    Promise.all([2026, 2027].map((year) => repository.listInvoices(year))),
    repository.listCustomers(),
    repository.listRecurrencePlans(),
  ])
  let rules = plans.map(
    ({ created: _created, owesFrom: _owesFrom, updated: _updated, ...rule }) => rule,
  )
  return JSON.stringify([invoices, customers, rules]).replaceAll(
    `{"name":null,"personId":"${TEST_PERSON_ID}"}`,
    `{"name":"${TEST_PERSON_NAME}","personId":null}`,
  )
}

describe('the people behind the records', () => {
  it('are linked over invoices of every kind, and nothing else in them changes', async () => {
    let { database, repository } = await openTestStore(createSeedState(dayOf(AT)))
    let report = await runImport({
      at: AT,
      beforeWriting: async () => {},
      database,
      isWriting: true,
      issuerNames: new Map([[EDITOR_ACCOUNT, EDITOR_NAME]]),
      pdf: createDrive().pdf,
      sheets: sheetsOf(sheetCells({})),
    })
    assert.deepEqual(report.problems, [])
    let { id: customerId } = await repository.createCustomer(customer(), AUTHOR)
    let { id: planId } = await repository.createRecurrencePlan(customerId, plan(), AUTHOR)

    let migrations = await loadMigrations(MIGRATIONS_DIRECTORY)
    let steps = migrations.length - migrations.findIndex(({ id }) => id === MIGRATION)
    let before = await readBy(repository)
    await database.migrate(migrations, { direction: 'down', step: steps })
    let old = await contentsOf(database)
    assert.equal(
      (await rowsOf(database, `SELECT created_by FROM customers WHERE id = '${customerId}'`))[0]
        ?.created_by,
      TEST_PERSON_NAME,
    )

    await database.migrate(migrations)
    assert.deepEqual(await rowsOf(database, 'PRAGMA foreign_key_check'), [])
    assert.deepEqual(await rowsOf(database, 'PRAGMA integrity_check'), [{ integrity_check: 'ok' }])
    let rule = await repository.getRecurrencePlan(planId)
    assert.deepEqual([rule?.created, rule?.updated], [null, null])
    assert.equal(await readBy(repository), before)

    await database.migrate(migrations, { direction: 'down', step: steps })
    assert.deepEqual(await contentsOf(database), old)
  })

  it('are refused beside a name, and so is nobody at all', async () => {
    let { database, repository } = await openTestStore(emptyState())
    let { id: customerId } = await repository.createCustomer(customer(), AUTHOR)
    let { id: planId } = await repository.createRecurrencePlan(customerId, plan(), AUTHOR)
    await repository.pauseRecurrence(planId, AUTHOR)
    let { invoice } = await issued(repository)
    await repository.recordDocumentVersion(invoice.id, rendered(invoice), AUTHOR)

    for (let [table, name, person] of [
      ['invoice_events', 'by', 'person_id'],
      ['document_versions', 'created_by', 'created_by_person_id'],
      ['customers', 'created_by', 'created_by_person_id'],
      ['recurrence_plans', 'paused_by', 'paused_by_person_id'],
    ]) {
      for (let change of [`${name} = 'Eva Malá'`, `${person} = NULL`]) {
        await assert.rejects(
          database.exec(rawSql(`UPDATE ${table} SET ${change}`)),
          (error: Error) => /CHECK constraint failed/.test(String(error.cause)),
          `${table} took ${change}`,
        )
      }
    }
  })
})
