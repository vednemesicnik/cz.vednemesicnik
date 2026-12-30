import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { migrateDatabase, openDatabase } from '../data/database.server.ts'
import { people, requests, sessions, settingsChanges } from '../data/schema.generated.ts'
import { deleteExpired } from './retention.server.ts'

describe('the nightly retention', () => {
  it('deletes what was decided six calendar months ago and keeps the rest', async () => {
    let opened = openDatabase(':memory:')
    try {
      let database = opened.database
      await migrateDatabase(database)
      for (let [token, doneAt, declinedAt] of [
        ['done-old', '2026-06-01T07:59:00.000Z', null],
        ['declined-old', null, '2026-05-31T12:00:00.000Z'],
        ['done-fresh', '2026-06-01T08:01:00.000Z', null],
        ['declined-fresh', null, '2026-11-01T08:00:00.000Z'],
        ['waiting', null, null],
      ] as const) {
        await database.create(requests, {
          account_role: 'member',
          contact_email: `${token}@external.test`,
          created_at: '2026-05-01T08:00:00.000Z',
          declined_at: declinedAt,
          done_at: doneAt,
          first_name: 'Petr',
          form_token_hash: token,
          id: newRowId(),
          kind: 'account',
          last_name: 'Malý',
          verified_at: '2026-05-01T08:05:00.000Z',
        })
      }

      let deleted = await deleteExpired(database, Temporal.Instant.from('2026-12-01T08:00:00Z'))

      assert.equal(deleted, 2)
      let left = await database.findMany(requests, { orderBy: ['form_token_hash', 'asc'] })
      assert.deepEqual(
        left.map((row) => row.form_token_hash),
        ['declined-fresh', 'done-fresh', 'waiting'],
      )
    } finally {
      await opened.close()
    }
  })

  it('counts the last day for an admission on the association’s clock', async () => {
    let opened = openDatabase(':memory:')
    try {
      let database = opened.database
      await migrateDatabase(database)
      await database.create(requests, {
        contact_email: 'adam.rezek@external.test',
        created_at: '2026-11-02T08:00:00.000Z',
        first_name: 'Adam',
        id: newRowId(),
        kind: 'membership',
        last_name: 'Řezek',
        verified_at: '2026-11-02T17:42:00.000Z',
      })

      assert.equal(await deleteExpired(database, Temporal.Instant.from('2027-11-02T22:59:00Z')), 0)
      assert.equal(await deleteExpired(database, Temporal.Instant.from('2027-11-02T23:01:00Z')), 1)
      assert.equal(await database.count(requests), 0)
    } finally {
      await opened.close()
    }
  })

  it('deletes the people nothing names any more, after their decisions went', async () => {
    let opened = openDatabase(':memory:')
    try {
      let database = opened.database
      await migrateDatabase(database)
      let at = '2026-05-01T08:00:00.000Z'
      for (let [id, email] of [
        ['cpersonold00000000000000', 'stara@vednemesicnik.test'],
        ['cpersonfresh000000000000', 'cerstva@vednemesicnik.test'],
        ['cpersongroup000000000000', 'skupina@vednemesicnik.test'],
        ['cpersonsession0000000000', 'prihlasena@vednemesicnik.test'],
      ] as const) {
        await database.create(people, { email, first_seen_at: at, id })
      }
      for (let [decidedBy, doneAt] of [
        ['cpersonold00000000000000', '2026-05-01T08:00:00.000Z'],
        ['cpersonfresh000000000000', '2026-11-01T08:00:00.000Z'],
      ] as const) {
        await database.create(requests, {
          account_role: 'member',
          contact_email: 'petr.maly@external.test',
          created_at: at,
          decided_by: decidedBy,
          done_at: doneAt,
          first_name: 'Petr',
          id: newRowId(),
          kind: 'account',
          last_name: 'Malý',
          verified_at: at,
        })
      }
      await database.create(settingsChanges, {
        at,
        field: 'account-group',
        id: newRowId(),
        new_value: 'spravci@vednemesicnik.test',
        old_value: null,
        person_id: 'cpersongroup000000000000',
      })
      let session = { created_at: at, data: '{}', expires_at: at, last_seen_at: at }
      await database.create(sessions, {
        ...session,
        email: 'prihlasena@vednemesicnik.test',
        id: 'session',
      })
      // A session nobody is signed into has no address, and must not keep everybody.
      await database.create(sessions, { ...session, email: null, id: 'anonymous' })

      await deleteExpired(database, Temporal.Instant.from('2026-12-01T08:00:00Z'))

      let left = await database.findMany(people, { orderBy: ['email', 'asc'] })
      assert.deepEqual(
        left.map((row) => row.email),
        [
          'cerstva@vednemesicnik.test',
          'prihlasena@vednemesicnik.test',
          'skupina@vednemesicnik.test',
        ],
      )
    } finally {
      await opened.close()
    }
  })
})
