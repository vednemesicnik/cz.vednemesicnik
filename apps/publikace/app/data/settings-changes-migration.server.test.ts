import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  type MigrationTrial,
  tryMigration,
} from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import { MIGRATIONS_DIRECTORY } from './database.server.ts'

/**
 * `20261230160000_settings_changes`: the people of the named accounts and of the sessions get a
 * row, and nothing else changes.
 */

const MIGRATION = '20261230160000_settings_changes'
const AT = '2026-12-20T09:00:00.000Z'
const LATER = '2026-12-21T09:00:00.000Z'
const TABLES = ['access_accounts', 'sessions']

function account(name: string, displayName: string | null): Record<string, unknown> {
  return {
    added_at: AT,
    display_name: displayName,
    email: `${name}@vednemesicnik.test`,
    id: `account-${name}`,
    is_admin: 0,
  }
}

function session(
  id: string,
  { at = AT, data, name }: { at?: string; data: string; name: string | null },
): Record<string, unknown> {
  let email = name === null ? null : `${name}@vednemesicnik.test`
  return { created_at: at, data, email, expires_at: LATER, id, last_seen_at: at }
}

/** The data of a session as `remix/session` keeps it: the values and the flashed ones. */
function signedIn(displayName: string): string {
  return JSON.stringify([{ editor: { displayName } }, {}])
}

const SEED = {
  access_accounts: [
    account('marie', 'Marie Horáková'),
    account('jakub', 'jakub@vednemesicnik.test'),
    account('eva', null),
  ],
  sessions: [
    session('marie-1', { data: signedIn('Marie Nováková'), name: 'marie' }),
    session('jan-2', { at: LATER, data: signedIn('Jan Novák'), name: 'jan' }),
    session('jan-1', { data: signedIn('Jan Starý'), name: 'jan' }),
    session('lenka-1', { data: signedIn('lenka@vednemesicnik.test'), name: 'lenka' }),
    session('broken-1', { data: 'not JSON', name: 'petr' }),
    session('empty-1', { data: '{}', name: 'tomas' }),
    session('nobody-1', { data: '[{},{}]', name: null }),
  ],
}

function tried(run: (trial: MigrationTrial) => Promise<void>): Promise<void> {
  return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, run)
}

async function contents(trial: MigrationTrial): Promise<unknown[]> {
  return Promise.all(TABLES.map((table) => trial.rows(`SELECT * FROM ${table} ORDER BY rowid`)))
}

describe('the migration of the changes of Settings', () => {
  it('gives a row to everybody who has signed in, under the name they signed in with', async () => {
    await tried(async (trial) => {
      await trial.up()
      await trial.holds()

      let people = await trial.rows('SELECT * FROM people ORDER BY email')
      for (let { id } of people) assert.ok(isRowId(id))
      assert.deepEqual(
        people.map((person) => [person['email'], person['display_name'], person['first_seen_at']]),
        [
          ['jakub@vednemesicnik.test', null, AT],
          ['jan@vednemesicnik.test', 'Jan Novák', LATER],
          ['lenka@vednemesicnik.test', null, AT],
          ['marie@vednemesicnik.test', 'Marie Horáková', AT],
          ['petr@vednemesicnik.test', null, AT],
          ['tomas@vednemesicnik.test', null, AT],
        ],
      )
    })
  })

  it('changes no other row, there and back', async () => {
    await tried(async (trial) => {
      let before = await contents(trial)
      await trial.up()
      assert.deepEqual(await contents(trial), before)
      await trial.down()
      await trial.holds()
      assert.deepEqual(await contents(trial), before)
    })
  })
})
