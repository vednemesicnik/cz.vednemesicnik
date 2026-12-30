import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { describe, it } from 'remix/test'

import { migrateDatabase, openDatabase } from './database.server.ts'
import { createKindGroupStore } from './kind-groups.server.ts'
import { createPersonStore } from './people.server.ts'

const AT = Temporal.Instant.from('2026-12-01T08:00:00Z')
const FIRST = 'spravci@vednemesicnik.test'
const SECOND = 'ucty-spravci@vednemesicnik.test'

describe('the kinds’ groups', () => {
  it('sets, replaces and takes away a group, and records each change once', async () => {
    let { close, database } = openDatabase(':memory:')
    try {
      await migrateDatabase(database)
      let groups = createKindGroupStore(database)
      let people = createPersonStore(database)
      let marie = await people.record('marie.horakova@vednemesicnik.test', 'Marie Horáková', AT)
      let unnamed = await people.record('jana.novakova@vednemesicnik.test', null, AT)

      assert.equal(await groups.setGroup('account', FIRST, marie.id, AT), true)
      assert.equal(await groups.setGroup('account', FIRST, marie.id, AT), false)
      assert.equal(await groups.setGroup('account', SECOND, unnamed.id, AT), true)
      assert.deepEqual([...(await groups.all())], [['account', SECOND]])
      assert.equal(await groups.setGroup('account', null, marie.id, AT), true)
      assert.equal(await groups.setGroup('account', null, marie.id, AT), false)
      assert.deepEqual([...(await groups.all())], [])

      let change = { at: AT, by: { email: null, name: 'Marie Horáková' }, field: 'account-group' }
      let by = { email: 'jana.novakova@vednemesicnik.test', name: null }
      assert.deepEqual(
        (await createSettingsChangeStore(database).all()).map(({ id: _id, ...each }) => each),
        [
          { ...change, newValue: null, oldValue: SECOND },
          { ...change, by, newValue: SECOND, oldValue: FIRST },
          { ...change, newValue: FIRST, oldValue: null },
        ],
      )
    } finally {
      await close()
    }
  })

  it('leaves the group as it was when the change cannot be recorded', async () => {
    let { close, database } = openDatabase(':memory:')
    try {
      await migrateDatabase(database)
      let groups = createKindGroupStore(database)

      await assert.rejects(groups.setGroup('account', FIRST, 'nobody', AT))
      assert.deepEqual([...(await groups.all())], [])
    } finally {
      await close()
    }
  })
})
