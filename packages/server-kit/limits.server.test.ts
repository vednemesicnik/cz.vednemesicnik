import { sql } from 'remix/data-table'
import { after, before, describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { type OpenDatabase, openDatabase } from './database.server.ts'
import { createLimitStore, type Limit, type LimitStore } from './limits.server.ts'
import { isRowId, newRowId } from './row-id.server.ts'

const AT = Temporal.Instant.from('2026-12-01T08:00:00Z')
const THREE_AN_HOUR: Limit = { cap: 3, window: Temporal.Duration.from({ hours: 1 }) }

let opened: OpenDatabase
let limits: LimitStore<'code' | 'form' | 'public_mail'>

describe('the limits', () => {
  before(async () => {
    opened = openDatabase(':memory:')
    /* The table as an app's migration creates it (the module's own comment). */
    await opened.database.exec(
      sql`CREATE TABLE limit_events (id INTEGER PRIMARY KEY, kind TEXT NOT NULL,
        key TEXT NOT NULL, at TEXT NOT NULL) STRICT`,
    )
    limits = createLimitStore(opened.database)
  })

  after(async () => {
    await opened.close()
  })

  it('lets the cap through in a window and says when the next place frees up', async () => {
    let key = 'petr.maly@external.test'
    for (let minutes of [0, 10, 20]) {
      assert.equal(await limits.reserve('code', key, THREE_AN_HOUR, AT.add({ minutes })), true)
    }
    let late = AT.add({ minutes: 30 })
    assert.equal(await limits.reserve('code', key, THREE_AN_HOUR, late), false)
    assert.deepEqual(
      await limits.nextFreeAt('code', key, THREE_AN_HOUR, late),
      AT.add({ hours: 1 }),
    )
    assert.equal(await limits.reserve('code', key, THREE_AN_HOUR, AT.add({ minutes: 61 })), true)

    // Another key and another kind count apart.
    assert.equal(await limits.reserve('code', 'jana@external.test', THREE_AN_HOUR, late), true)
    assert.equal(await limits.reserve('form', key, THREE_AN_HOUR, late), true)
  })

  it('never lets requests in parallel past the cap', async () => {
    let results = await Promise.all(
      Array.from({ length: 6 }, () => limits.reserve('public_mail', '', THREE_AN_HOUR, AT)),
    )
    assert.equal(results.filter(Boolean).length, 3)
  })

  it('sweeps the events older than a moment', async () => {
    let deleted = await limits.sweep(AT.add({ minutes: 15 }))
    assert.ok(deleted >= 4)
    let left = await opened.database.exec(
      sql`SELECT count(*) AS n FROM limit_events WHERE at < ${'2026-12-01T08:15:00.000Z'}`,
    )
    assert.equal(Number(left.rows?.[0]?.['n']), 0)
  })
})

describe('the limits of an app keyed by CUIDs', () => {
  it('writes each event with the ID the app makes', async () => {
    let keyed = openDatabase(':memory:')
    try {
      await keyed.database.exec(
        sql`CREATE TABLE limit_events (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL,
          key TEXT NOT NULL, at TEXT NOT NULL) STRICT`,
      )
      let store = createLimitStore<'form'>(keyed.database, { newId: newRowId })

      assert.equal(await store.reserve('form', 'local', THREE_AN_HOUR, AT), true)

      let written = await keyed.database.exec(sql`SELECT id FROM limit_events`)
      assert.equal(written.rows?.length, 1)
      assert.ok(isRowId(written.rows?.[0]?.['id']))
    } finally {
      await keyed.close()
    }
  })
})
