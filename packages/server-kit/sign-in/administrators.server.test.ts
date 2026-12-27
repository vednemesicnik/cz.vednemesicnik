import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { openDatabase } from '../database.server.ts'
import { newRowId } from '../row-id.server.ts'
import { type AdministratorStore, createAdministratorStore } from './administrators.server.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'

let opened: ReturnType<typeof openDatabase> | undefined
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
    await opened.database.exec(sql`CREATE TABLE administrators (
      id TEXT PRIMARY KEY NOT NULL, email TEXT NOT NULL UNIQUE, added_by TEXT, added_at TEXT NOT NULL
    ) STRICT`)
    await opened.database.exec(sql`CREATE TABLE people (
      id TEXT PRIMARY KEY NOT NULL, email TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL
    ) STRICT`)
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
    let tomasId = await idOf(TOMAS)
    assert.deepEqual(await administrators.remove(MARIE, tomasId), { ok: true })
    assert.deepEqual(await administrators.remove(MARIE, tomasId), {
      ok: false,
      reason: 'not-found',
    })
    assert.equal(await administrators.isAdministrator(TOMAS), false)
  })

  it('lets one of two administrators removing each other at once stay', async () => {
    await administrators.seedFirst(MARIE, AT)
    await administrators.add(MARIE, TOMAS, AT)
    let [marieId, tomasId] = [await idOf(MARIE), await idOf(TOMAS)]

    let answers = await Promise.all([
      administrators.remove(MARIE, tomasId),
      administrators.remove(TOMAS, marieId),
    ])
    assert.deepEqual(answers, [{ ok: true }, { ok: false, reason: 'not-admin' }])
    assert.equal((await administrators.list()).length, 1)
  })

  it('lists them as they were added, with the names Google gave', async () => {
    await administrators.seedFirst(MARIE, AT)
    await administrators.add(MARIE, TOMAS, AT)
    await opened!.database.exec(
      sql`INSERT INTO people (id, email, display_name) VALUES (${newRowId()}, ${MARIE}, 'Marie Horáková')`,
    )

    let listed = await administrators.list()
    assert.deepEqual(
      listed.map(({ addedByName, displayName, email }) => ({ addedByName, displayName, email })),
      [
        { addedByName: null, displayName: 'Marie Horáková', email: MARIE },
        { addedByName: 'Marie Horáková', displayName: null, email: TOMAS },
      ],
    )
  })
})
