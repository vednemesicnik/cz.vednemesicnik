import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { openDatabase } from '../database.server.ts'
import { createSettingsChangeStore } from '../settings-changes/settings-changes.server.ts'
import { createListedGroupStore, type ListedGroupStore } from './listed-groups.server.ts'

const AT = Temporal.Instant.from('2026-12-29T10:00:00Z')
const ADMINISTRATOR = 'marie.horakova@vednemesicnik.test'
const SOMEBODY = 'tomas.dvorak@vednemesicnik.test'
const BOARD = 'vybor@vednemesicnik.test'
const TREASURY = 'hospodareni@vednemesicnik.test'

let opened: ReturnType<typeof openDatabase> | undefined
let administrators: Set<string>
let groups: ListedGroupStore

describe('the store of listed groups', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await opened.database.exec(sql`CREATE TABLE access_groups (
      id TEXT PRIMARY KEY NOT NULL, email TEXT NOT NULL UNIQUE, name TEXT, added_at TEXT NOT NULL
    ) STRICT`)
    administrators = new Set([ADMINISTRATOR])
    groups = createListedGroupStore(opened.database, {
      isAdministrator: async (_transaction, email) => administrators.has(email),
      table: 'access_groups',
    })
  })

  after(async () => {
    await opened?.close()
  })

  it('adds a group once, by an administrator only', async () => {
    assert.deepEqual(await groups.add(SOMEBODY, BOARD, 'Výbor', AT), {
      ok: false,
      reason: 'not-admin',
    })
    assert.deepEqual(await groups.add(ADMINISTRATOR, BOARD, 'Výbor', AT), { ok: true })
    assert.deepEqual(await groups.add(ADMINISTRATOR, BOARD, null, AT), {
      ok: false,
      reason: 'duplicate',
    })
    assert.deepEqual(
      (await groups.list()).map(({ addedAt, email, name }) => ({ addedAt, email, name })),
      [{ addedAt: AT, email: BOARD, name: 'Výbor' }],
    )
  })

  it('lists them as they were added, two of one moment included', async () => {
    await groups.add(ADMINISTRATOR, BOARD, null, AT)
    await groups.add(ADMINISTRATOR, TREASURY, null, AT)

    assert.deepEqual(
      (await groups.list()).map(({ email }) => email),
      [BOARD, TREASURY],
    )
    assert.deepEqual([...(await groups.emails())].sort(), [TREASURY, BOARD])
  })

  it('removes a group by its row, by an administrator only', async () => {
    await groups.add(ADMINISTRATOR, BOARD, null, AT)
    let [board] = await groups.list()

    assert.deepEqual(await groups.remove(SOMEBODY, board!.id), { ok: false, reason: 'not-admin' })
    assert.deepEqual(await groups.remove(ADMINISTRATOR, board!.id), { ok: true })
    assert.deepEqual(await groups.remove(ADMINISTRATOR, board!.id), {
      ok: false,
      reason: 'not-found',
    })
    assert.deepEqual(await groups.list(), [])
  })

  it('keeps the name of a listed group and of no other', async () => {
    await groups.add(ADMINISTRATOR, BOARD, null, AT)
    await groups.recordName(BOARD, 'Výbor')
    await groups.recordName(TREASURY, 'Hospodaření')

    assert.deepEqual(
      (await groups.list()).map(({ email, name }) => ({ email, name })),
      [{ email: BOARD, name: 'Výbor' }],
    )
  })

  it('seeds a group and leaves one already there as it is', async () => {
    await groups.seed(BOARD, 'Výbor', AT)
    await groups.seed(BOARD, 'Jiné jméno', AT.add({ hours: 1 }))

    assert.deepEqual(
      (await groups.list()).map(({ addedAt, name }) => ({ addedAt, name })),
      [{ addedAt: AT, name: 'Výbor' }],
    )
  })

  it('records a group added and removed, and nothing of a refused change', async () => {
    await opened!.database.exec(sql`CREATE TABLE people (
      id TEXT PRIMARY KEY NOT NULL, email TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL
    ) STRICT`)
    await opened!.database.exec(sql`CREATE TABLE settings_changes (
      id TEXT PRIMARY KEY NOT NULL, at TEXT NOT NULL, person_id TEXT NOT NULL REFERENCES people (id),
      field TEXT NOT NULL, old_value TEXT, new_value TEXT
    ) STRICT`)
    await opened!.database.exec(
      sql`INSERT INTO people (id, email, display_name)
          VALUES ('marie', ${ADMINISTRATOR}, 'Marie Horáková')`,
    )
    let recording = createListedGroupStore(opened!.database, {
      changeField: 'accessGroup',
      isAdministrator: async (_transaction, email) => administrators.has(email),
      table: 'access_groups',
    })

    await recording.add(ADMINISTRATOR, BOARD, 'Výbor', AT)
    await recording.add(ADMINISTRATOR, BOARD, 'Výbor', AT)
    let [board] = await recording.list()
    await recording.remove(SOMEBODY, board!.id)
    await recording.remove(ADMINISTRATOR, board!.id)

    let changes = await createSettingsChangeStore(opened!.database).all()
    assert.deepEqual(
      changes.map(({ field, newValue, oldValue }) => ({ field, newValue, oldValue })),
      [
        { field: 'accessGroup', newValue: null, oldValue: BOARD },
        { field: 'accessGroup', newValue: BOARD, oldValue: null },
      ],
    )
  })
})
