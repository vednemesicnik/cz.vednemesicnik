import { schemaDifferences, schemaSnapshot } from './schema-snapshot.server.ts'
import { migrationName, withScratch } from './scratch-database.server.ts'

/**
 * Every way a migration does not undo itself, one line each, empty when each `down.sql` gives back
 * the schema its `up.sql` met. The tables are empty: what happens to rows is the test of the
 * migration that moves them (`migration-trial.server.ts`).
 *
 * @param directory The app's `db/migrations`.
 */
export function roundTripDepartures(directory: string): Promise<string[]> {
  return withScratch(directory, async ({ database, migrations }) => {
    let departures: string[] = []
    for (let migration of migrations) {
      let name = migrationName(migration)
      let before = await schemaSnapshot(database)
      await database.migrate(migrations, { to: migration.id })
      if (migration.down === undefined) {
        departures.push(`${name}: no down.sql`)
        continue
      }
      try {
        await database.migrate(migrations, { direction: 'down', step: 1 })
      } catch (error) {
        /* The next migrations would meet whatever a failed script left. */
        let { cause, message } = error as Error
        return [
          ...departures,
          `${name}: down.sql fails: ${cause instanceof Error ? cause.message : message}`,
        ]
      }
      let differences = schemaDifferences(before, await schemaSnapshot(database))
      if (differences.length > 0) {
        return [...departures, `${name}: down.sql leaves ${differences.join(', ')} different`]
      }
      await database.migrate(migrations, { to: migration.id })
    }
    return departures
  })
}
