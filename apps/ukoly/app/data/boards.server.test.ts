import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { type BoardDraft, type BoardStore, createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'

const REDAKCE: BoardDraft = {
  groupEmail: 'redakce@vednemesicnik.test',
  key: 'redakce',
  name: 'Redakce',
}
const SPOLEK: BoardDraft = {
  groupEmail: 'vsichni@vednemesicnik.test',
  key: 'spolek',
  name: 'Spolek',
}

let opened: OpenDatabase | undefined
let boards: BoardStore
let marie: { email: string; id: string }
let jana: { email: string; id: string }

async function names(): Promise<string[]> {
  return (await boards.list()).map(({ name }) => name)
}

describe('the board store', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    await createAdministratorStore(opened.database).seedFirst(MARIE, AT)
    let people = createPeopleStore(opened.database)
    await people.recordSignIn(MARIE, 'Marie Horáková', AT)
    await people.recordSignIn(JANA, '', AT)
    marie = { email: MARIE, id: (await people.find(MARIE))!.id }
    jana = { email: JANA, id: (await people.find(JANA))!.id }
    boards = createBoardStore(opened.database)
  })

  after(async () => {
    await opened?.close()
  })

  it('reads a board back with who added it', async () => {
    assert.deepEqual(await boards.add(marie, SPOLEK, AT), { ok: true })

    let board = await boards.findByKey('spolek')
    assert.equal(board?.addedBy, 'Marie Horáková')
    assert.equal(board?.addedAt.toString(), AT.toString())
    assert.equal(board?.closedAt, null)
    assert.equal(await boards.findByKey('redakce'), null)
  })

  it('names somebody without a name by their address', async () => {
    await createAdministratorStore(opened!.database).add(MARIE, JANA, AT)
    await boards.add(jana, SPOLEK, AT)

    assert.equal((await boards.findByKey('spolek'))?.addedBy, JANA)
  })

  it('lists the boards as they were added, the closed ones last', async () => {
    await boards.add(marie, SPOLEK, AT)
    await boards.add(marie, REDAKCE, AT)
    assert.deepEqual(await names(), ['Spolek', 'Redakce'])

    await boards.close(MARIE, 'spolek', AT)
    assert.deepEqual(await names(), ['Redakce', 'Spolek'])
  })

  it('refuses a name, a key or a group of another open board', async () => {
    await boards.add(marie, SPOLEK, AT)

    let clashes = [
      [{ ...REDAKCE, name: SPOLEK.name }, 'duplicate-name'],
      [{ ...REDAKCE, key: SPOLEK.key }, 'duplicate-key'],
      [{ ...REDAKCE, groupEmail: SPOLEK.groupEmail }, 'duplicate-group'],
    ] as const
    for (let [draft, reason] of clashes) {
      assert.deepEqual(await boards.add(marie, draft, AT), { ok: false, reason })
    }
    assert.deepEqual(await names(), ['Spolek'])
  })

  it('gives the name and the group of a closed board to another, never its key', async () => {
    await boards.add(marie, SPOLEK, AT)
    await boards.close(MARIE, 'spolek', AT)

    assert.deepEqual(await boards.add(marie, SPOLEK, AT), { ok: false, reason: 'duplicate-key' })
    assert.deepEqual(await boards.add(marie, { ...SPOLEK, key: 'spolek-2' }, AT), { ok: true })
  })

  it('adds one board of two sent for the same group at once', async () => {
    let results = await Promise.all([
      boards.add(marie, SPOLEK, AT),
      boards.add(marie, { ...SPOLEK, key: 'vsichni', name: 'Všichni' }, AT),
    ])

    assert.deepEqual(
      results.map(({ ok }) => ok),
      [true, false],
    )
  })

  it('changes the name and the group, and takes its own values back', async () => {
    await boards.add(marie, SPOLEK, AT)
    await boards.add(marie, REDAKCE, AT)

    let change = { groupEmail: 'vybor@vednemesicnik.test', name: 'Redakce a web' }
    assert.deepEqual(await boards.edit(MARIE, 'redakce', change, AT), { ok: true })
    assert.deepEqual(await boards.edit(MARIE, 'redakce', change, AT), { ok: true })
    let board = await boards.findByKey('redakce')
    assert.equal(board?.name, 'Redakce a web')
    assert.equal(board?.groupEmail, 'vybor@vednemesicnik.test')

    assert.deepEqual(await boards.edit(MARIE, 'redakce', { ...change, name: 'Spolek' }, AT), {
      ok: false,
      reason: 'duplicate-name',
    })
  })

  it('changes nothing about a closed board, nor about one that is not there', async () => {
    await boards.add(marie, SPOLEK, AT)
    await boards.close(MARIE, 'spolek', AT)

    let closed = { ok: false, reason: 'closed' }
    assert.deepEqual(await boards.edit(MARIE, 'spolek', REDAKCE, AT), closed)
    assert.deepEqual(await boards.close(MARIE, 'spolek', AT.add({ hours: 1 })), closed)
    assert.equal((await boards.findByKey('spolek'))?.closedAt?.toString(), AT.toString())
    assert.deepEqual(await boards.close(MARIE, 'redakce', AT), { ok: false, reason: 'not-found' })
  })

  it('refuses every change by somebody who does not administer', async () => {
    await boards.add(marie, SPOLEK, AT)

    let refusal = { ok: false, reason: 'not-admin' }
    assert.deepEqual(await boards.add(jana, REDAKCE, AT), refusal)
    assert.deepEqual(await boards.edit(JANA, 'spolek', REDAKCE, AT), refusal)
    assert.deepEqual(await boards.close(JANA, 'spolek', AT), refusal)
  })
})
