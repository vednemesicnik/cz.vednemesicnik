import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createOrganiserGroupStore, type OrganiserGroupStore } from './organiser-groups.server.ts'
import { createUserStore, type UserStore } from './users.server.ts'

const AT = Temporal.Instant.from('2026-12-09T08:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const EVA = 'eva.mala@vednemesicnik.test'
const JAKUB = 'jakub.novak@vednemesicnik.test'

let opened: OpenDatabase | undefined
let users: UserStore
let groups: OrganiserGroupStore

describe('the users and the organiser groups', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    users = createUserStore(opened.database)
    groups = createOrganiserGroupStore(opened.database)
    await users.seedInitialAdmin(MARIE, AT)
  })

  after(async () => {
    await opened?.close()
  })

  it('seeds the first administrator only while there is none', async () => {
    assert.equal(await users.seedInitialAdmin(EVA, AT), false)
    assert.deepEqual(
      (await users.listAdministrators()).map((user) => user.email),
      [MARIE],
    )
  })

  it('writes a sign-in as a row, and keeps the role of one who has it', async () => {
    await users.recordSignIn(JAKUB, 'Jakub Novák', AT)
    await users.recordSignIn(MARIE, 'Marie Horáková', AT.add({ hours: 1 }))

    let jakub = await users.find(JAKUB)
    assert.equal(jakub?.isAdmin, false)
    assert.equal(jakub?.displayName, 'Jakub Novák')
    let marie = await users.find(MARIE)
    assert.equal(marie?.isAdmin, true)
    assert.equal(marie?.lastSignedInAt?.toString(), AT.add({ hours: 1 }).toString())
  })

  it('makes a user who signed in an administrator, and refuses a second time', async () => {
    await users.recordSignIn(JAKUB, 'Jakub Novák', AT)

    assert.deepEqual(await users.addAdministrator(MARIE, JAKUB, AT), { ok: true })
    assert.deepEqual(await users.addAdministrator(MARIE, JAKUB, AT), {
      ok: false,
      reason: 'duplicate',
    })
    assert.equal((await users.find(JAKUB))?.displayName, 'Jakub Novák')
  })

  it('lists a new administrator last, one who signed in long before included', async () => {
    await users.recordSignIn(JAKUB, 'Jakub Novák', AT.subtract({ hours: 48 }))
    await users.addAdministrator(MARIE, EVA, AT)
    await users.addAdministrator(MARIE, JAKUB, AT.add({ hours: 1 }))

    let listed = await users.listAdministrators()
    assert.deepEqual(
      listed.map((user) => user.email),
      [MARIE, EVA, JAKUB],
    )
    assert.equal(listed[2]?.adminSince.toString(), AT.add({ hours: 1 }).toString())
  })

  it('lets only an administrator change anything', async () => {
    let refused = { ok: false, reason: 'not-admin' }
    assert.deepEqual(await users.addAdministrator(JAKUB, EVA, AT), refused)
    assert.deepEqual(await users.removeAdministrator(JAKUB, newRowId()), refused)
    assert.deepEqual(await groups.add(JAKUB, 'vybor@vednemesicnik.test', null, AT), refused)
    assert.deepEqual(await groups.remove(JAKUB, newRowId()), refused)
  })

  it('keeps one’s own role and the last administrator, and removes another', async () => {
    await users.addAdministrator(MARIE, EVA, AT)
    let [marie, eva] = await users.listAdministrators()

    assert.deepEqual(await users.removeAdministrator(MARIE, marie?.id ?? 0), {
      ok: false,
      reason: 'self',
    })
    assert.deepEqual(await users.removeAdministrator(MARIE, eva?.id ?? 0), { ok: true })
    assert.equal((await users.find(EVA))?.isAdmin, false)
    assert.deepEqual(await users.removeAdministrator(MARIE, eva?.id ?? 0), {
      ok: false,
      reason: 'not-found',
    })

    // With Eva back, she removes Marie, and is left the one administrator.
    await users.addAdministrator(MARIE, EVA, AT)
    assert.deepEqual(await users.removeAdministrator(EVA, marie?.id ?? 0), { ok: true })
    assert.deepEqual(
      (await users.listAdministrators()).map((user) => user.email),
      [EVA],
    )
  })

  it('refuses a removal from someone who is no longer an administrator', async () => {
    let [marie] = await users.listAdministrators()
    await users.recordSignIn(EVA, 'Eva Malá', AT)
    assert.deepEqual(await users.removeAdministrator(EVA, marie?.id ?? 0), {
      ok: false,
      reason: 'not-admin',
    })
  })

  it('adds a group once, keeps its name current and removes it', async () => {
    assert.deepEqual(await groups.add(MARIE, 'vybor@vednemesicnik.test', null, AT), { ok: true })
    assert.deepEqual(await groups.add(MARIE, 'vybor@vednemesicnik.test', null, AT), {
      ok: false,
      reason: 'duplicate',
    })

    await groups.recordName('vybor@vednemesicnik.test', 'Výbor spolku')
    await groups.recordName('jinde@vednemesicnik.test', 'Jinde')
    let [vybor] = await groups.list()
    assert.equal(vybor?.name, 'Výbor spolku')
    assert.equal((await groups.list()).length, 1)

    assert.deepEqual(await groups.remove(MARIE, vybor?.id ?? 0), { ok: true })
    assert.deepEqual(await groups.list(), [])
  })
})
