import { createAppAccountStore } from '@vednemesicnik/server-kit/app-account/connected-account.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { tryMigration } from '@vednemesicnik/server-kit/migrations/migration-trial.server.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { describe, it } from 'remix/test'

import { ACCOUNT_FIELD } from '../domain/settings-fields.ts'
import { MIGRATIONS_DIRECTORY } from './database.server.ts'
import { createKindGroupStore } from './kind-groups.server.ts'

/**
 * `20261230120000_drop_group_changes` takes the table away and leaves the record of Settings with
 * every change it held. A rollback brings it back in the shape `down.sql` of
 * `20261230090000_settings_changes` works on.
 */

const MIGRATION = '20261230120000_drop_group_changes'
const EARLY = '2026-12-24T09:00:00.000Z'
const LATE = '2026-12-28T09:00:00.000Z'
const AFTERWARDS = '2026-12-30T15:00:00.000Z'

const MARIE = 'cmarie000000000000000000'
const JANA = 'cjana0000000000000000000'

const FIRST = 'spravci@vednemesicnik.test'
const SECOND = 'ucty-spravci@vednemesicnik.test'
const DONATIONS = 'dary-vyrizeni@vednemesicnik.test'

const PEOPLE = [
  {
    display_name: 'Marie Horáková',
    email: 'marie.horakova@vednemesicnik.test',
    first_seen_at: EARLY,
    id: MARIE,
  },
  { email: 'jana.novakova@vednemesicnik.test', first_seen_at: EARLY, id: JANA },
]

type GroupChange = {
  at: string
  id: string
  kind: string
  new_group: string | null
  old_group: string | null
  person_id: string
}

/* Two changes of one moment, not in the order of their IDs, so that only the `rowid` tells which was
   written first. */
const SET: GroupChange = {
  at: EARLY,
  id: 'cz0000000000000000000000',
  kind: 'account',
  new_group: FIRST,
  old_group: null,
  person_id: MARIE,
}
const REPLACED: GroupChange = {
  at: EARLY,
  id: 'ca0000000000000000000000',
  kind: 'account',
  new_group: SECOND,
  old_group: FIRST,
  person_id: JANA,
}
const REMOVED: GroupChange = {
  at: LATE,
  id: 'cb0000000000000000000000',
  kind: 'account',
  new_group: null,
  old_group: SECOND,
  person_id: MARIE,
}

/** A change of a group as the record of Settings holds it. */
function recorded({ at, id, kind, new_group, old_group, person_id }: GroupChange) {
  return {
    at,
    field: `${kind}-group`,
    id,
    new_value: new_group,
    old_value: old_group,
    person_id,
  }
}

const SEED = {
  people: PEOPLE,
  group_changes: [SET, REPLACED, REMOVED],
  settings_changes: [SET, REPLACED, REMOVED].map(recorded),
}

const GROUP_CHANGES = `SELECT at, id, kind, new_group, old_group, person_id
  FROM group_changes ORDER BY rowid`
const RECORD = 'SELECT * FROM settings_changes ORDER BY rowid'
const TABLES = `SELECT name FROM sqlite_schema
  WHERE name IN ('group_changes', 'settings_changes') ORDER BY name`

describe('the migration that drops the table of group changes', () => {
  it('leaves the record of Settings as it was', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async (trial) => {
      let changes = createSettingsChangeStore(trial.database)
      let before = await changes.all()
      assert.equal(before.length, 3)

      await trial.up()
      await trial.holds()

      assert.deepEqual(await trial.rows(TABLES), [{ name: 'settings_changes' }])
      assert.deepEqual(await changes.all(), before)
    }))

  it('copies a change the record lacks to its place by time', () => {
    let seed = { ...SEED, settings_changes: [recorded(SET), recorded(REMOVED)] }
    return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, seed, async (trial) => {
      await trial.up()
      await trial.holds()

      let changes = await createSettingsChangeStore(trial.database).all()
      assert.deepEqual(
        changes.map((change) => change.id),
        [REMOVED.id, REPLACED.id, SET.id],
      )
      assert.deepEqual(changes[1], {
        at: Temporal.Instant.from(EARLY),
        by: { email: 'jana.novakova@vednemesicnik.test', name: null },
        field: 'account-group',
        id: REPLACED.id,
        newValue: SECOND,
        oldValue: FIRST,
      })
    })
  })

  it('drops nothing when the record tells a change differently', () => {
    let seed = {
      ...SEED,
      settings_changes: [recorded(SET), { ...recorded(REPLACED), person_id: MARIE }],
    }
    return tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, seed, async (trial) => {
      let groupChanges = await trial.rows(GROUP_CHANGES)
      let record = await trial.rows(RECORD)

      await assert.rejects(trial.up(), (error: Error) => {
        assert.match(String(error.cause ?? error), /UNIQUE constraint failed: settings_changes\.id/)
        return true
      })

      assert.deepEqual(await trial.rows(GROUP_CHANGES), groupChanges)
      assert.deepEqual(await trial.rows(RECORD), record)
    })
  })

  it('comes back with the changes of groups made since, through both rollbacks', () =>
    tryMigration(MIGRATIONS_DIRECTORY, MIGRATION, SEED, async (trial) => {
      await trial.up()
      let at = Temporal.Instant.from(AFTERWARDS)
      await createKindGroupStore(trial.database).setGroup('donation', DONATIONS, MARIE, at)
      let account = createAppAccountStore(trial.database, {
        changeField: ACCOUNT_FIELD,
        key: Buffer.alloc(32),
      })
      await account.connect({
        at,
        by: 'marie.horakova@vednemesicnik.test',
        email: 'zadosti.app@vednemesicnik.test',
        refreshToken: 'refresh-token',
      })
      let record = await trial.rows(RECORD)
      assert.equal(record.length, 5)

      await trial.down()
      await trial.holds()

      let groupChanges = await trial.rows(GROUP_CHANGES)
      assert.deepEqual(groupChanges.slice(0, 3), [SET, REPLACED, REMOVED])
      assert.deepEqual(
        groupChanges.slice(3).map((change) => ({ ...change, id: '' })),
        [
          {
            at: AFTERWARDS,
            id: '',
            kind: 'donation',
            new_group: DONATIONS,
            old_group: null,
            person_id: MARIE,
          },
        ],
      )
      assert.deepEqual(await trial.rows(RECORD), record)

      await trial.down()
      await trial.holds()

      assert.deepEqual(await trial.rows(TABLES), [{ name: 'group_changes' }])
      assert.deepEqual(await trial.rows(GROUP_CHANGES), groupChanges)
    }))
})
