import { readFile } from 'node:fs/promises'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { schemaModule } from '@vednemesicnik/server-kit/migrations/schema-module.server.ts'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY, SCHEMA_FILE } from './database.server.ts'

describe('schema.generated.ts', () => {
  it('describes the schema the migrations make', async () => {
    assert.equal(
      await readFile(SCHEMA_FILE, 'utf8'),
      await schemaModule(MIGRATIONS_DIRECTORY),
      'Run `pnpm db:types` and commit the file.',
    )
  })
})
