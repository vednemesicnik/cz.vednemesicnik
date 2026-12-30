import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { stamp } from '../domain/time.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore, type PeopleStore } from './people.server.ts'
import { administrators, links, people as peopleTable, sessions } from './schema.generated.ts'

const AT = Temporal.Instant.from('2026-12-17T02:00:00Z')
const LONG_AGO = AT.subtract({ hours: 24 * 400 })
/** Named by nothing but what a test says. */
const JANA = 'jana.novakova@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'

let opened: OpenDatabase
let people: PeopleStore

function administratorOf(email: string, addedBy: string | null) {
  return { added_at: stamp(LONG_AGO), added_by: addedBy, email, id: newRowId() }
}

/** The column of each reference to a row of `people`, with a row that names somebody by it. */
const BY_ID: Record<string, (id: string) => Promise<unknown>> = {
  'links.updated_by': (id) =>
    opened.database.create(links, {
      id: newRowId(),
      label: 'Publikace',
      position: 1,
      updated_at: stamp(LONG_AGO),
      updated_by: id,
      url: 'https://publikace.vednemesicnik.test/',
    }),
}

/** The tables that name a person by their address. */
const BY_ADDRESS: Record<string, (email: string) => Promise<unknown>> = {
  'administrators.added_by': (email) =>
    opened.database.create(administrators, administratorOf(TOMAS, email)),
  'administrators.email': (email) =>
    opened.database.create(administrators, administratorOf(email, null)),
  'sessions.email': (email) =>
    opened.database.create(sessions, {
      created_at: stamp(LONG_AGO),
      data: '{}',
      email,
      expires_at: stamp(AT.add({ hours: 1 })),
      id: 'session',
      last_seen_at: stamp(LONG_AGO),
    }),
}

async function addresses(): Promise<string[]> {
  let rows = await opened.database.findMany(peopleTable, { orderBy: ['email', 'asc'] })
  return rows.map(({ email }) => email)
}

describe('the sweep of the people nothing names', () => {
  beforeEach(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    people = createPeopleStore(opened.database)
    await people.recordSignIn(JANA, 'Jana Nováková', LONG_AGO)
  })

  afterEach(() => opened.close())

  it('deletes somebody nothing names', async () => {
    assert.equal(await people.sweep(AT), 1)
    assert.deepEqual(await addresses(), [])
  })

  for (let [column, name] of Object.entries(BY_ID)) {
    it(`keeps somebody named by ${column} alone`, async () => {
      await name((await people.find(JANA))!.id)
      assert.equal(await people.sweep(AT), 0)
      assert.deepEqual(await addresses(), [JANA])
    })
  }

  for (let [column, name] of Object.entries(BY_ADDRESS)) {
    it(`keeps somebody named by ${column} alone`, async () => {
      await name(JANA)
      assert.equal(await people.sweep(AT), 0)
      assert.deepEqual(await addresses(), [JANA])
    })
  }

  /* A reference the sweep does not know would fail every night's run for good. */
  it('knows every reference to a person in the schema', async () => {
    let result = await opened.database.exec(
      `SELECT tables.name || '.' || keys."from" AS reference
        FROM sqlite_schema AS tables JOIN pragma_foreign_key_list(tables.name) AS keys
        WHERE tables.type = 'table' AND keys."table" = 'people'
        ORDER BY reference`,
    )
    assert.deepEqual(
      (result.rows ?? []).map(({ reference }) => reference),
      Object.keys(BY_ID),
    )
  })

  it('leaves somebody whose first sign-in may still be under way', async () => {
    await people.recordSignIn(TOMAS, 'Tomáš Dvořák', AT)
    await people.sweep(AT)
    assert.deepEqual(await addresses(), [TOMAS])
    await people.sweep(AT.add({ milliseconds: 1 }))
    assert.deepEqual(await addresses(), [])
  })
})
