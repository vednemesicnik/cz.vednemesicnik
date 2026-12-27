import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import type { OrderedColumn } from '../domain/column-order.ts'
import { type BoardStore, createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'
import { createTaskStore, type TaskStore } from './tasks.server.ts'

const MARIE = 'marie.horakova@vednemesicnik.test'
const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')

let opened: OpenDatabase
let boards: BoardStore
let tasks: TaskStore
let board: string
let marie: string

/** Adds a task and answers its number. */
async function add(title: string, isReady = false): Promise<number> {
  let added = await tasks.add(
    marie,
    board,
    { description: null, dueOn: null, formKey: newKey(), isReady, links: [], title },
    AT,
  )
  return added.ok ? added.number : 0
}

async function columnOf(state: OrderedColumn): Promise<{ id: string; title: string }[]> {
  let shown = await tasks.listOnBoard(board, AT)
  return shown.filter((task) => task.state === state)
}

async function titlesOf(state: OrderedColumn): Promise<string> {
  return (await columnOf(state)).map(({ title }) => title).join(' ')
}

function idsOf(rows: readonly { id: string }[]): string[] {
  return rows.map(({ id }) => id)
}

describe('the order of a column (12a)', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    let { database } = opened
    await migrateDatabase(database)
    await createAdministratorStore(database).seedFirst(MARIE, AT)
    let people = createPeopleStore(database)
    await people.recordSignIn(MARIE, 'Marie Horáková', AT)
    marie = (await people.find(MARIE))!.id
    boards = createBoardStore(database)
    tasks = createTaskStore(database)
    await boards.add(
      { email: MARIE, id: marie },
      { groupEmail: 'vsichni@vednemesicnik.test', key: 'spolek', name: 'Spolek' },
      AT,
    )
    board = (await boards.findByKey('spolek'))!.id
    for (let title of ['A', 'B', 'C', 'D']) await add(title)
    for (let title of ['X', 'Y']) await add(title, true)
  })

  after(async () => {
    await opened?.close()
  })

  it('moves a task by one place, to the start and to the place a drag ended at', async () => {
    let [first, , third, fourth] = idsOf(await columnOf('backlog'))
    let seen = async () => idsOf(await columnOf('backlog'))
    assert.deepEqual(await tasks.order(third!, 'backlog', await seen(), 'up'), { ok: true })
    assert.equal(await titlesOf('backlog'), 'A C B D')
    assert.deepEqual(await tasks.order(fourth!, 'backlog', await seen(), 'top'), { ok: true })
    assert.equal(await titlesOf('backlog'), 'D A C B')
    assert.deepEqual(await tasks.order(first!, 'backlog', await seen(), 3), { ok: true })
    assert.equal(await titlesOf('backlog'), 'D C B A')
    assert.equal(await titlesOf('ready'), 'X Y')
  })

  it('leaves the version and the history of the task alone', async () => {
    let column = await columnOf('ready')
    await tasks.order(column[1]!.id, 'ready', idsOf(column), 'up')
    assert.equal(await titlesOf('ready'), 'Y X')
    let task = (await tasks.find(board, 6))!
    assert.equal(task.version, 1)
    assert.deepEqual(
      task.history.map(({ kind }) => kind),
      ['created'],
    )
  })

  it('refuses an order that changed meanwhile, and a task that left the column', async () => {
    let seen = idsOf(await columnOf('backlog'))
    await tasks.order(seen[0]!, 'backlog', seen, 'down')
    let changed = { ok: false, reason: 'changed' }
    assert.deepEqual(await tasks.order(seen[3]!, 'backlog', seen, 'up'), changed)
    assert.equal(await titlesOf('backlog'), 'B A C D')

    let ready = idsOf(await columnOf('ready'))
    assert.deepEqual(await tasks.order(seen[0]!, 'ready', ready, 'up'), changed)
    await tasks.move(marie, ready[0]!, { move: 'take' }, AT)
    await tasks.move(marie, ready[0]!, { move: 'start', version: 2 }, AT)
    assert.deepEqual(await tasks.order(ready[0]!, 'ready', ready, 'down'), changed)
    assert.deepEqual(await tasks.order(newRowId(), 'ready', ready, 'down'), {
      ok: false,
      reason: 'missing',
    })
  })

  it('stands still on a closed board', async () => {
    let seen = idsOf(await columnOf('backlog'))
    await boards.close(MARIE, 'spolek', AT)
    assert.deepEqual(await tasks.order(seen[1]!, 'backlog', seen, 'up'), {
      ok: false,
      reason: 'closed',
    })
    assert.equal(await titlesOf('backlog'), 'A B C D')
  })

  it('keeps the places of the tasks that come after it is set', async () => {
    let seen = idsOf(await columnOf('backlog'))
    await tasks.order(seen[3]!, 'backlog', seen, 'top')
    await add('E')
    assert.equal(await titlesOf('backlog'), 'D A B C E')
  })
})
