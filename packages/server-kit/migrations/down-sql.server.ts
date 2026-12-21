import { framed, NO_TRANSACTION, schemaChange } from './schema-change.ts'
import {
  findMigration,
  migrateToBefore,
  migrationName,
  type Scratch,
  withScratch,
} from './scratch-database.server.ts'
import { schemaDifferences, schemaSnapshot, type SchemaSnapshot } from './schema-snapshot.server.ts'

const COMMENT = '-- Undoes `up.sql`.'

/** Whether `script`, run on the migrated schema, gives `before` back; the database is left as it was. */
async function givesBack(
  { database }: Scratch,
  script: string,
  before: SchemaSnapshot,
): Promise<boolean> {
  await database.executeScript('SAVEPOINT trial;')
  try {
    await database.executeScript(script)
    return schemaDifferences(await schemaSnapshot(database), before).length === 0
  } catch {
    return false
  } finally {
    await database.executeScript('ROLLBACK TO trial; RELEASE trial;')
  }
}

/**
 * The `down.sql` of a migration, from the schema before its `up.sql` and after it.
 *
 * It knows the schema, not the data: what `up.sql` deleted or translated is a `Check:` comment to
 * settle in the review (`docs/migrations.md` § Writing `down.sql`).
 *
 * @param directory The app's `db/migrations`.
 * @param name The migration's directory; the newest one when left out.
 */
export function downSql(directory: string, name?: string): Promise<string> {
  return withScratch(directory, async (scratch) => {
    let { database, migrations } = scratch
    let migration = findMigration(migrations, name)
    await migrateToBefore(scratch, migration)
    let before = await schemaSnapshot(database)
    await database.migrate(migrations, { to: migration.id })
    let after = await schemaSnapshot(database)

    let change = schemaChange(after, before, { dropsColumns: true, suffix: 'old' })
    if (change.script === '') {
      throw new Error(
        `${migrationName(migration)}: up.sql leaves the schema as it was, so only you know what undoes it. Write down.sql by hand.`,
      )
    }
    if (!(await givesBack(scratch, change.script, before))) {
      change = schemaChange(after, before, { dropsColumns: false, suffix: 'old' })
    }

    /* The runner takes the transaction's mode from `up.sql` for both directions. */
    if (migration.up.trimStart().startsWith(NO_TRANSACTION)) return framed(COMMENT, change.script)

    let referredTo = change.rebuilt.find((table) =>
      after.tables.some(({ references }) =>
        references.some((reference) => reference.table === table),
      ),
    )
    if (referredTo !== undefined) {
      throw new Error(
        `${migrationName(migration)}: undoing it rebuilds ${referredTo}, which other rows refer to, and that needs the foreign keys off. Start up.sql with \`${NO_TRANSACTION}\` and give it the frame of docs/migrations.md § Rebuilding a table, then run this again.`,
      )
    }
    return `${COMMENT}\n\n${change.script}\n`
  })
}
