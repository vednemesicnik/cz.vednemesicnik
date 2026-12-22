import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { migrateDatabase, openDatabase } from '../data/database.server.ts'
import { rosterDismissals } from '../data/schema.generated.ts'
import { createSuggestionStore } from '../data/suggestions.server.ts'
import { now, stamp } from '../domain/time.ts'
import { createTestApp } from '../test-app.server.ts'
import { startDismissalSweep } from './dismissal-sweep.server.ts'

describe('the sweep of dismissed proposals', () => {
  it('deletes at the start what is older than twelve months and keeps the rest', async () => {
    let app = await createTestApp()
    try {
      let monthsAgo = (months: number) =>
        stamp(now().toZonedDateTimeISO('UTC').subtract({ months }).toInstant())
      for (let [id, email, dismissedAt] of [
        ['cdismissedold00000000000', 'stara@external.test', monthsAgo(13)],
        ['cdismissedfresh000000000', 'nova@external.test', monthsAgo(11)],
      ] as const) {
        await app.database.create(rosterDismissals, {
          contribution: 'article',
          dismissed_at: dismissedAt,
          email,
          id,
          reason: 'dismissal',
        })
      }
      let errors: unknown[] = []
      let sweep = startDismissalSweep({
        database: app.database,
        reportError: (error) => {
          errors.push(error)
        },
      })
      await sweep.stop()

      let left = await app.database.findMany(rosterDismissals)
      assert.deepEqual(
        left.map(({ email }) => email),
        ['nova@external.test'],
      )
      assert.equal(errors.length, 0)
    } finally {
      await app.close()
    }
  })

  it('writes the file anew on the next run when it was in use, with nothing more to delete', async (testContext) => {
    testContext.mock.method(console, 'warn', () => {})
    let directory = await mkdtemp(join(tmpdir(), 'publikace-sweep-'))
    let path = join(directory, 'app.sqlite')
    let { close, database } = openDatabase(path)
    let reader = new DatabaseSync(path)
    try {
      await migrateDatabase(database)
      let suggestions = createSuggestionStore(database)
      let at = now()
      await database.create(rosterDismissals, {
        contribution: 'article',
        dismissed_at: stamp(at.toZonedDateTimeISO('UTC').subtract({ months: 13 }).toInstant()),
        email: 'stara@external.test',
        id: 'cdismissedold00000000000',
        reason: 'erasure',
      })
      await database.exec(sql`PRAGMA busy_timeout = 1`)
      reader.exec('BEGIN')
      reader.prepare('SELECT * FROM roster_dismissals').all()
      await assert.rejects(suggestions.sweep(at), /may still be in the database file/)
      assert.equal(await database.count(rosterDismissals), 0)
      await assert.rejects(suggestions.sweep(at), /may still be in the database file/)

      reader.exec('COMMIT')
      assert.equal(await suggestions.sweep(at), 0)
      assert.equal((await readFile(path)).includes('stara@external.test'), false)
    } finally {
      reader.close()
      await close()
      await rm(directory, { force: true, recursive: true })
    }
  })
})
