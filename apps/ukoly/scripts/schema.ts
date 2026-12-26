import { relative } from 'node:path'
import { runSchemaCommand } from '@vednemesicnik/server-kit/migrations/command.server.ts'

import { MIGRATIONS_DIRECTORY, SCHEMA_FILE } from '../app/data/database.server.ts'

/*
 * `pnpm db:types`, `db:down` and `db:rebuild` (the server kit's `docs/migrations.md`). They work on
 * databases in memory and never open the app's file.
 */
let file = await runSchemaCommand(process.argv.slice(2), {
  migrationsDirectory: MIGRATIONS_DIRECTORY,
  schemaFile: SCHEMA_FILE,
})
console.log(`Written: ${relative(process.cwd(), file)}`)
