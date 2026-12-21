import type { Database } from 'remix/data-table'
import { rawSql } from 'remix/data-table'

import * as assert from '../assert.ts'
import { readRow } from '../row-reader.server.ts'
import { identifier } from './sql-text.ts'
import { findMigration, migrateToBefore, withScratch } from './scratch-database.server.ts'

/** A row of a schema no longer current, which no generated type describes. */
export type TrialRow = Record<string, unknown>

/** A database one migration away from having it. */
export type MigrationTrial = {
  /** The number of rows in each table. */
  counts(tables: readonly string[]): Promise<Record<string, number>>
  database: Database
  /** Rolls the migration back. */
  down(): Promise<void>
  /** Every reference finds its row, the file is whole and the foreign keys are on. */
  holds(): Promise<void>
  rows(query: string): Promise<TrialRow[]>
  /** Applies the migration. */
  up(): Promise<void>
}

/**
 * Hands `run` a database at the migration before `migration`, holding `seed`.
 *
 * @param directory The app's `db/migrations`.
 * @param migration The migration's directory, `20261220120000_cuid_row_ids`.
 * @param seed Rows by table in the shape that schema had, inserted in this order; the
 *   references are checked once all of them are in.
 */
export function tryMigration(
  directory: string,
  migration: string,
  seed: Record<string, readonly TrialRow[]>,
  run: (trial: MigrationTrial) => Promise<void>,
): Promise<void> {
  return withScratch(directory, async (scratch) => {
    let { database, migrations } = scratch
    let tried = findMigration(migrations, migration)
    await migrateToBefore(scratch, tried)

    await database.transaction(async (transaction) => {
      /* Checked once every row is in, so two tables may refer to each other's rows. */
      await transaction.exec(rawSql('PRAGMA defer_foreign_keys = ON'))
      for (let [table, rows] of Object.entries(seed)) {
        for (let row of rows) {
          let columns = Object.keys(row)
          await transaction.exec(
            rawSql(
              `INSERT INTO ${identifier(table)} (${columns.map(identifier).join(', ')})
                VALUES (${columns.map(() => '?').join(', ')})`,
              Object.values(row),
            ),
          )
        }
      }
    })

    async function rowsOf(query: string): Promise<TrialRow[]> {
      let result = await database.exec(rawSql(query))
      /* The driver's rows have no prototype, which `deepEqual` tells from a literal. */
      return (result.rows ?? []).map((row) => ({ ...row }))
    }

    await run({
      async counts(tables) {
        let found: Record<string, number> = {}
        for (let table of tables) {
          let [row] = await rowsOf(`SELECT count(*) AS count FROM ${identifier(table)}`)
          found[table] = readRow(table, row ?? {}).integer('count')
        }
        return found
      },
      database,
      async down() {
        await database.migrate(migrations, { direction: 'down', step: 1 })
      },
      async holds() {
        assert.deepEqual(await rowsOf('PRAGMA foreign_key_check'), [])
        assert.deepEqual(await rowsOf('PRAGMA integrity_check'), [{ integrity_check: 'ok' }])
        assert.deepEqual(await rowsOf('PRAGMA foreign_keys'), [{ foreign_keys: 1 }])
      },
      rows: rowsOf,
      async up() {
        await database.migrate(migrations, { to: tried.id })
      },
    })
  })
}
