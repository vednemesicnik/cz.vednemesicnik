import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createInvitableGroupStore, type InvitableGroupStore } from './invitable-groups.server.ts'

const AT = Temporal.Instant.from('2026-12-09T08:00:00Z')
const LATER = AT.add({ hours: 1 })
const MARIE = 'marie.horakova@vednemesicnik.test'
const BOARD = 'vybor@vednemesicnik.test'
const PROOFREADERS = 'korektury@vednemesicnik.test'

let opened: OpenDatabase | undefined
let groups: InvitableGroupStore

describe('the groups a meeting may invite', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    groups = createInvitableGroupStore(opened.database)
    await createAdministratorStore(opened.database).seedFirst(MARIE, AT)
    await createPeopleStore(opened.database).recordSignIn(MARIE, 'Marie Horáková', AT)
  })

  after(async () => {
    await opened?.close()
  })

  it('names a listed group from the directory, one listed without a name too', async () => {
    await groups.add(MARIE, BOARD, null, AT)
    await groups.add(MARIE, PROOFREADERS, 'Korektury', LATER)

    await groups.recordName(BOARD, 'Výbor spolku')
    await groups.recordName(PROOFREADERS, 'Korektoři')
    await groups.recordName('jinde@vednemesicnik.test', 'Jinde')

    assert.deepEqual(
      (await groups.list()).map(({ email, name }) => ({ email, name })),
      [
        { email: BOARD, name: 'Výbor spolku' },
        { email: PROOFREADERS, name: 'Korektoři' },
      ],
    )
  })

  it('seeds a group once and leaves one already listed as it is', async () => {
    await groups.seed(BOARD, 'Výbor spolku', AT)
    let listed = await groups.list()

    await groups.seed(BOARD, 'Jiné jméno', LATER)

    assert.deepEqual(await groups.list(), listed)
    assert.deepEqual(
      listed.map(({ addedAt, email, name }) => ({ addedAt, email, name })),
      [{ addedAt: AT, email: BOARD, name: 'Výbor spolku' }],
    )
  })
})
