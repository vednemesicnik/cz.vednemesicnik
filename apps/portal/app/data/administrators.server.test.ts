import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { type AdministratorStore, createAdministratorStore } from './administrators.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'

let opened: OpenDatabase | undefined
let administrators: AdministratorStore

async function idOf(email: string): Promise<string> {
  let found = (await administrators.list()).find((administrator) => administrator.email === email)
  assert.ok(found, email)
  return found.id
}

describe('the administrator store', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    administrators = createAdministratorStore(opened.database)
  })

  after(async () => {
    await opened?.close()
  })

  it('seeds the first administrator only while there is none', async () => {
    assert.equal(await administrators.seedFirst(MARIE, AT), true)
    assert.equal(await administrators.seedFirst(TOMAS, AT), false)

    let listed = await administrators.list()
    assert.deepEqual(
      listed.map(({ addedBy, email }) => ({ addedBy, email })),
      [{ addedBy: null, email: MARIE }],
    )
  })

  it('adds an administrator once, by an administrator only', async () => {
    await administrators.seedFirst(MARIE, AT)

    assert.deepEqual(await administrators.add(JANA, TOMAS, AT), { ok: false, reason: 'not-admin' })
    assert.deepEqual(await administrators.add(MARIE, TOMAS, AT), { ok: true })
    assert.deepEqual(await administrators.add(MARIE, TOMAS, AT), { ok: false, reason: 'duplicate' })
    assert.equal(await administrators.isAdministrator(TOMAS), true)
  })

  it('keeps the last administrator and refuses removing oneself', async () => {
    await administrators.seedFirst(MARIE, AT)
    assert.deepEqual(await administrators.remove(MARIE, await idOf(MARIE)), {
      ok: false,
      reason: 'self',
    })

    await administrators.add(MARIE, TOMAS, AT)
    assert.deepEqual(await administrators.remove(MARIE, await idOf(TOMAS)), { ok: true })
    assert.equal(await administrators.isAdministrator(TOMAS), false)
  })
})
