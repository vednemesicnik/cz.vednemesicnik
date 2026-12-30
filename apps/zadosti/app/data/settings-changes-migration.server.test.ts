import { createAppAccountStore } from '@vednemesicnik/server-kit/app-account/connected-account.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { describe, it } from 'remix/test'

import { ACCOUNT_FIELD } from '../domain/settings-fields.ts'
import { MIGRATIONS_DIRECTORY } from './database.server.ts'
import { createKindGroupStore } from './kind-groups.server.ts'

/**
 * `20261230090000_settings_changes` copies the changes of groups into the changes of Settings. A
 * database from before it keeps every change with its author, its time and its place among those of
 * one moment, and a rollback takes the changes of groups made since back with the rest.
 */

const MIGRATION = '20261230090000_settings_changes'
const AT = '2026-12-24T09:00:00.000Z'
const LATER = '2026-12-30T10:00:00.000Z'

const MARIE = 'cmarie000000000000000000'
const JANA = 'cjana0000000000000000000'

const FIRST = 'spravci@vednemesicnik.test'
const SECOND = 'ucty-spravci@vednemesicnik.test'
const DONATIONS = 'dary-vyrizeni@vednemesicnik.test'

const SEED = {
  people: [
    {
      display_name: 'Marie Horáková',
      email: 'marie.horakova@vednemesicnik.test',
      first_seen_at: AT,
      id: MARIE,
    },
    { email: 'jana.novakova@vednemesicnik.test', first_seen_at: AT, id: JANA },
  ],
  kind_groups: [{ group_email: SECOND, id: 'cgroup000000000000000000', kind: 'account' }],
  group_changes: [
    /* Not in the order of the IDs, so that only the `rowid` tells which was written first. */
    { at: AT, id: 'cz0000000000000000000000', kind: 'account', new_group: FIRST, person_id: MARIE },
    {
      at: AT,
      id: 'ca0000000000000000000000',
      kind: 'account',
      new_group: SECOND,
      old_group: FIRST,
      person_id: JANA,
    },
  ],
}

const OLD_CHANGES = `SELECT id, at, kind, old_group, new_group, person_id
  FROM group_changes ORDER BY rowid`

describe('the changes of groups as changes of Settings', () => {
  it('keep their author, time and order, and take the new ones back on a rollback', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async (trial) => {
      let before = await trial.rows(OLD_CHANGES)
      await trial.up()
      await trial.holds()

      let marie = { email: null, name: 'Marie Horáková' }
      let jana = { email: 'jana.novakova@vednemesicnik.test', name: null }
      let change = { at: Temporal.Instant.from(AT), field: 'account-group' }
      assert.deepEqual(await createSettingsChangeStore(trial.database).all(), [
        { ...change, by: jana, id: SEED.group_changes[1]!.id, newValue: SECOND, oldValue: FIRST },
        { ...change, by: marie, id: SEED.group_changes[0]!.id, newValue: FIRST, oldValue: null },
      ])
      assert.deepEqual(await trial.rows(OLD_CHANGES), before)

      let groups = createKindGroupStore(trial.database)
      await groups.setGroup('donation', DONATIONS, MARIE, Temporal.Instant.from(LATER))
      let account = createAppAccountStore(trial.database, {
        changeField: ACCOUNT_FIELD,
        key: Buffer.alloc(32),
      })
      await account.connect({
        at: Temporal.Instant.from(LATER),
        by: 'marie.horakova@vednemesicnik.test',
        email: 'zadosti.app@vednemesicnik.test',
        refreshToken: 'refresh-token',
      })
      await trial.down()
      await trial.holds()

      let [added, ...others] = (await trial.rows(OLD_CHANGES)).toReversed()
      assert.deepEqual(others.toReversed(), before)
      assert.deepEqual(
        { ...added, id: '' },
        {
          at: LATER,
          id: '',
          kind: 'donation',
          new_group: DONATIONS,
          old_group: null,
          person_id: MARIE,
        },
      )
    }))
})
