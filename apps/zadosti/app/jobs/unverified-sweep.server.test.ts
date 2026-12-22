import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { migrateDatabase, openDatabase } from '../data/database.server.ts'
import { codes, limitEvents, requestOutcomes, requests } from '../data/schema.generated.ts'
import { startUnverifiedSweep, sweepUnverified } from './unverified-sweep.server.ts'

describe('the hourly sweep', () => {
  it('deletes what is older than 24 hours and keeps the rest', async () => {
    let opened = openDatabase(':memory:')
    try {
      let database = opened.database
      await migrateDatabase(database)
      for (let [token, createdAt, verifiedAt] of [
        ['old', '2026-11-30T07:59:00.000Z', null],
        ['fresh', '2026-11-30T08:01:00.000Z', null],
        ['waiting', '2026-11-20T08:00:00.000Z', '2026-11-20T08:05:00.000Z'],
      ] as const) {
        let requestId = newRowId()
        await database.create(requests, {
          account_role: 'member',
          contact_email: `${token}@external.test`,
          created_at: createdAt,
          first_name: 'Petr',
          form_token_hash: token,
          id: requestId,
          kind: 'account',
          last_name: 'Malý',
          verified_at: verifiedAt,
        })
        await database.create(codes, {
          code_hash: 'hash',
          created_at: createdAt,
          expires_at: createdAt,
          id: newRowId(),
          request_id: requestId,
        })
      }
      for (let at of ['2026-11-30T07:00:00.000Z', '2026-11-30T09:00:00.000Z']) {
        await database.create(limitEvents, { at, id: newRowId(), key: 'local', kind: 'form' })
      }
      // An outcome is kept for an hour, not for 24.
      for (let [token, at] of [
        ['lost-earlier', '2026-12-01T06:59:00.000Z'],
        ['lost-now', '2026-12-01T07:01:00.000Z'],
      ] as const) {
        await database.create(requestOutcomes, {
          contact_email: 'petr.maly@external.test',
          created_at: at,
          outcome: 'sent',
          since: at,
          source: null,
          token_hash: token,
        })
      }

      let deleted = await sweepUnverified(database, Temporal.Instant.from('2026-12-01T08:00:00Z'))

      assert.deepEqual(deleted, { events: 1, outcomes: 1, requests: 1 })
      let outcomes = await database.findMany(requestOutcomes)
      assert.deepEqual(
        outcomes.map((row) => row.token_hash),
        ['lost-now'],
      )
      let left = await database.findMany(requests, { orderBy: ['form_token_hash', 'asc'] })
      assert.deepEqual(
        left.map((row) => row.form_token_hash),
        ['fresh', 'waiting'],
      )
      assert.equal(await database.count(codes), 2)
    } finally {
      await opened.close()
    }
  })

  it('reports that what was deleted is still in the file', async (testContext) => {
    testContext.mock.method(console, 'warn', () => {})
    testContext.mock.method(console, 'error', () => {})
    let directory = await mkdtemp(join(tmpdir(), 'zadosti-sweep-'))
    let path = join(directory, 'zadosti.sqlite')
    let { close, database } = openDatabase(path)
    let reader = new DatabaseSync(path)
    try {
      await migrateDatabase(database)
      await database.exec(sql`PRAGMA busy_timeout = 1`)
      reader.exec('BEGIN')
      reader.prepare('SELECT id FROM requests').all()
      await database.create(limitEvents, {
        at: '2026-11-30T07:00:00.000Z',
        id: newRowId(),
        key: 'jana.novotna@external.test',
        kind: 'code',
      })

      let reported: unknown[] = []
      await startUnverifiedSweep(database, {
        reportError: (error) => reported.push(error),
      }).stop()
      assert.equal(reported.length, 1)
      assert.equal(await database.count(limitEvents), 0)
    } finally {
      reader.close()
      await close()
      await rm(directory, { force: true, recursive: true })
    }
  })
})
