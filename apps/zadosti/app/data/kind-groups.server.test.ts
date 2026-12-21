import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { migrateDatabase, openDatabase } from './database.server.ts'
import { createKindGroupStore } from './kind-groups.server.ts'
import { createPersonStore } from './people.server.ts'

const AT = Temporal.Instant.from('2026-12-01T08:00:00Z')
const FIRST = 'spravci@vednemesicnik.test'
const SECOND = 'ucty-spravci@vednemesicnik.test'

describe('the kinds’ groups', () => {
  it('sets, replaces and takes away a group, and lists the changes of one moment last first', async () => {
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

      let change = { at: AT, id: '', kind: 'account' }
      assert.deepEqual(
        (await groups.changes()).map((each) => ({ ...each, id: '' })),
        [
          { ...change, by: 'Marie Horáková', newGroup: null, oldGroup: SECOND },
          { ...change, by: 'jana.novakova@vednemesicnik.test', newGroup: SECOND, oldGroup: FIRST },
          { ...change, by: 'Marie Horáková', newGroup: FIRST, oldGroup: null },
        ],
      )
    } finally {
      await close()
    }
  })
})
