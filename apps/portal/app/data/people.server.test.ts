import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import { stamp } from '../domain/time.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore, type PeopleStore } from './people.server.ts'
import * as schema from './schema.generated.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')
const LATER = AT.add({ hours: 2 })
const MARIE = 'marie.horakova@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'
const EVA = 'eva.mala@vednemesicnik.test'
const PETR = 'petr.svoboda@vednemesicnik.test'

let opened: OpenDatabase | undefined
let people: PeopleStore

async function emails(): Promise<string[]> {
  let rows = await opened!.database.findMany(schema.people, { orderBy: ['email', 'asc'] })
  return rows.map((row) => row.email)
}

describe('the people store', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    people = createPeopleStore(opened.database)
  })

  after(async () => {
    await opened?.close()
  })

  it('keeps the name Google gave at the latest sign-in', async () => {
    await people.recordSignIn(JANA, 'Jana', AT)
    await people.recordSignIn(JANA, 'Jana Nováková', LATER)
    assert.equal(await people.displayName(JANA), 'Jana Nováková')
    assert.equal(await people.displayName(EVA), null)
  })

  it('sweeps only the people nothing names and nobody saw lately', async () => {
    for (let email of [MARIE, JANA, PETR, TOMAS]) await people.recordSignIn(email, email, AT)
    await people.recordSignIn(EVA, EVA, LATER)
    await createAdministratorStore(opened!.database).seedFirst(MARIE, AT)
    await opened!.database.create(schema.sessions, {
      created_at: stamp(AT),
      data: '{}',
      email: JANA,
      expires_at: stamp(AT.add({ hours: 168 })),
      id: 's1',
      last_seen_at: stamp(AT),
    })
    await opened!.database.create(schema.links, {
      id: newRowId(),
      label: 'Publikace',
      position: 0,
      updated_at: stamp(AT),
      updated_by: PETR,
      url: 'https://publikace.vednemesicnik.test/',
    })

    assert.equal(await people.sweep(AT.add({ hours: 1 })), 1)
    assert.deepEqual(await emails(), [EVA, JANA, MARIE, PETR])
  })

  it('keeps who added an administrator, named in Settings, while that one administers', async () => {
    let administrators = createAdministratorStore(opened!.database)
    let remove = async (email: string) => {
      let listed = (await administrators.list()).find((one) => one.email === email)
      assert.deepEqual(await administrators.remove(MARIE, listed!.id), { ok: true })
    }
    await people.recordSignIn(MARIE, 'Marie Horáková', AT)
    await people.recordSignIn(JANA, 'Jana Nováková', AT)
    await administrators.seedFirst(MARIE, AT)
    await administrators.add(MARIE, JANA, AT)
    await administrators.add(JANA, PETR, AT)
    await remove(JANA)

    assert.equal(await people.sweep(LATER), 0)
    let petr = (await administrators.list()).find((one) => one.email === PETR)
    assert.equal(petr?.addedByName, 'Jana Nováková')

    await remove(PETR)
    assert.equal(await people.sweep(LATER), 1)
    assert.deepEqual(await emails(), [MARIE])
  })
})
