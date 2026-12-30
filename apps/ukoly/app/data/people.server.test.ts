import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore, type PeopleStore } from './people.server.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')
const JANA = 'jana.novakova@vednemesicnik.test'

let opened: OpenDatabase
let people: PeopleStore

describe('the people store', () => {
  before(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    people = createPeopleStore(opened.database)
  })

  after(() => opened.close())

  it('gives the addresses of the people it knows, by their IDs', async () => {
    await people.recordSignIn(JANA, 'Jana Nováková', AT)
    let { id } = (await people.find(JANA))!
    assert.deepEqual(await people.emailsOf([id, 'nobody']), new Map([[id, JANA]]))
  })
})
