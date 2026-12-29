import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/** `20261229114045_drop_last_signed_in_at`: the accounts lose the column and nothing else. */

const MIGRATION = '20261229114045_drop_last_signed_in_at'
const AT = '2026-12-20T09:00:00.000Z'
const LATER = '2026-12-21T09:00:00.000Z'

/* The IDs run against the order of writing, so a copy written in the order of the IDs shows. */
const ACCOUNTS = [
  {
    added_at: AT,
    display_name: 'Marie Horáková',
    email: 'marie@vednemesicnik.test',
    id: 'account-c',
    is_admin: 1,
  },
  {
    added_at: AT,
    display_name: 'Jakub Novák',
    email: 'jakub@vednemesicnik.test',
    id: 'account-b',
    is_admin: 0,
  },
  {
    added_at: LATER,
    display_name: null,
    email: 'eva@vednemesicnik.test',
    id: 'account-a',
    is_admin: 0,
  },
]

/* Marie has a time, Jakub signed in with none stored, and Eva has never signed in. */
const SEED = {
  access_accounts: ACCOUNTS.map((account) => ({
    ...account,
    last_signed_in_at: account.id === 'account-c' ? LATER : null,
  })),
  access_groups: [
    { added_at: AT, email: 'vybor@vednemesicnik.test', id: 'group', name: 'Výbor redakce' },
  ],
  sessions: [
    {
      created_at: AT,
      data: '{}',
      email: 'marie@vednemesicnik.test',
      expires_at: LATER,
      id: 'session',
      last_seen_at: AT,
    },
  ],
}

const ALL_ACCOUNTS = 'SELECT * FROM access_accounts ORDER BY rowid'

describe('the migration that drops the last sign-in', () => {
  it('keeps the accounts, their order, the groups and the sessions, there and back', async () => {
    await tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async (trial) => {
      await trial.up()
      await trial.holds()
      assert.deepEqual(await trial.rows(ALL_ACCOUNTS), ACCOUNTS)
      assert.deepEqual(await trial.rows('SELECT * FROM access_groups'), SEED.access_groups)
      assert.deepEqual(await trial.rows('SELECT * FROM sessions'), SEED.sessions)

      await trial.down()
      await trial.holds()
      assert.deepEqual(
        await trial.rows(ALL_ACCOUNTS),
        ACCOUNTS.map((account) => ({ ...account, last_signed_in_at: null })),
      )
      assert.deepEqual(await trial.rows('SELECT * FROM access_groups'), SEED.access_groups)
      assert.deepEqual(await trial.rows('SELECT * FROM sessions'), SEED.sessions)
    })
  })
})
