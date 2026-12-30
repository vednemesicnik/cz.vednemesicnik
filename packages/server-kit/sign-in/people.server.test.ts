import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { type OpenDatabase, openDatabase } from '../database.server.ts'
import { isRowId } from '../row-id.server.ts'
import { createPeopleStore, type PeopleStore, sweepPeople } from './people.server.ts'

const NIGHT = Temporal.Instant.from('2026-12-17T02:00:00Z')
const LONG_AGO = NIGHT.subtract({ hours: 24 * 400 })
const JANA = 'jana.novakova@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'

let opened: OpenDatabase
let people: PeopleStore

beforeEach(async () => {
  opened = openDatabase(':memory:')
  let { database } = opened
  await database.exec(sql`CREATE TABLE people (
    id TEXT PRIMARY KEY NOT NULL, email TEXT NOT NULL UNIQUE, display_name TEXT,
    first_seen_at TEXT NOT NULL
  ) STRICT`)
  await database.exec(sql`CREATE TABLE administrators (
    id TEXT PRIMARY KEY NOT NULL, email TEXT NOT NULL UNIQUE, added_by TEXT, added_at TEXT NOT NULL
  ) STRICT`)
  await database.exec(sql`CREATE TABLE sessions (id TEXT PRIMARY KEY, email TEXT) STRICT`)
  await database.exec(sql`CREATE TABLE notes (
    id TEXT PRIMARY KEY NOT NULL, title TEXT,
    written_by TEXT REFERENCES people (id), checked_by TEXT REFERENCES people (id)
  ) STRICT`)
  await database.exec(sql`CREATE TABLE "group" (
    "order" TEXT NOT NULL REFERENCES "People" (id) ON DELETE CASCADE
  ) STRICT`)
  people = createPeopleStore(database)
})

afterEach(() => opened.close())

describe('the people store', () => {
  it('knows nobody who never signed in', async () => {
    assert.equal(await people.find(JANA), null)
  })

  it('keeps one row for each address, with the name Google gave at the latest sign-in', async () => {
    await people.recordSignIn(JANA, 'Jana Nováková', LONG_AGO)
    await people.recordSignIn(TOMAS, '', LONG_AGO)
    let first = await people.find(JANA)
    await people.recordSignIn(JANA, 'Jana Dvořáková', NIGHT)

    assert.ok(isRowId(first?.id))
    assert.deepEqual(await people.find(JANA), { ...first!, displayName: 'Jana Dvořáková' })
    assert.equal((await people.find(TOMAS))?.displayName, null)
  })
})

/** What names Jana, by the column it is in. */
const NAMED: Record<string, (id: string) => ReturnType<typeof sql>> = {
  'administrators.added_by': () =>
    sql`INSERT INTO administrators VALUES ('first', ${TOMAS}, ${JANA}, '')`,
  'administrators.email': () => sql`INSERT INTO administrators VALUES ('first', ${JANA}, NULL, '')`,
  'group.order': (id) => sql`INSERT INTO "group" VALUES (${id})`,
  'notes.checked_by': (id) => sql`INSERT INTO notes VALUES ('first', NULL, NULL, ${id})`,
  'notes.written_by': (id) => sql`INSERT INTO notes VALUES ('first', NULL, ${id}, NULL)`,
  'sessions.email': () => sql`INSERT INTO sessions VALUES ('first', ${JANA})`,
}

describe('the sweep of the people nothing names', () => {
  it('deletes somebody nothing names, though their address stands in a text', async () => {
    await people.recordSignIn(JANA, 'Jana Nováková', LONG_AGO)
    await opened.database.exec(sql`INSERT INTO notes VALUES ('first', ${JANA}, NULL, NULL)`)

    assert.equal(await sweepPeople(opened.database, NIGHT), 1)
    assert.equal(await people.find(JANA), null)
  })

  for (let [column, statement] of Object.entries(NAMED)) {
    it(`keeps somebody named by ${column} alone, and nobody else`, async () => {
      await people.recordSignIn(JANA, 'Jana Nováková', LONG_AGO)
      await people.recordSignIn('eva.mala@vednemesicnik.test', 'Eva Malá', LONG_AGO)
      await opened.database.exec(statement((await people.find(JANA))!.id))

      assert.equal(await sweepPeople(opened.database, NIGHT), 1)
      assert.notEqual(await people.find(JANA), null)
    })
  }

  it('leaves somebody whose first sign-in may still be under way', async () => {
    await people.recordSignIn(JANA, 'Jana Nováková', NIGHT.subtract({ minutes: 60 }))
    assert.equal(await sweepPeople(opened.database, NIGHT), 0)
    assert.equal(await sweepPeople(opened.database, NIGHT.add({ milliseconds: 1 })), 1)
  })
})
