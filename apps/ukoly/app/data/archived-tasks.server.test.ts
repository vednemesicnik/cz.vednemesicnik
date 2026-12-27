import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { after, before, describe, it } from 'remix/test'

import { doneShownSince } from '../domain/done-period.ts'
import { now, pragueDay } from '../domain/time.ts'
import { FAKE_ACCOUNTS } from '../fake-people.ts'
import { type SeededTask, seedTasks, workOf } from '../seed-tasks.server.ts'
import type { ArchivedTask, ArchivePart, ArchiveRequest } from './archived-tasks.server.ts'
import { createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'
import { createTaskStore } from './tasks.server.ts'

/** A task with nothing but what its state takes. */
function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 70, isReady: true, title, ...changes }
}

function cancelled(title: string, daysAgo: number, reason: string | null = null): SeededTask {
  return task(title, { steps: [{ by: 'marie', daysAgo, move: { move: 'cancel', reason } }] })
}

const TASKS: readonly SeededTask[] = [
  task('Čeká'),
  task('Hotový nedávno', { steps: workOf('marie', { done: 29, started: 60, taken: 65 }) }),
  task('Tisk plakátů', {
    steps: [
      { by: 'tomas', daysAgo: 66, move: 'take' },
      { by: 'eliska', daysAgo: 65, move: 'take' },
      { by: 'tomas', daysAgo: 60, move: 'start' },
      { by: 'tomas', daysAgo: 40, move: { move: 'finish', result: 'Vytištěno.' } },
    ],
  }),
  task('Autobus', {
    steps: [
      { by: 'jana', daysAgo: 50, move: 'take' },
      { by: 'marie', daysAgo: 49, move: { move: 'cancel', reason: 'Poprvé.' } },
      { by: 'marie', daysAgo: 48, move: 'restore' },
      { by: 'tomas', daysAgo: 47, move: 'take' },
      { by: 'eliska', daysAgo: 46, move: 'take' },
      { by: 'marie', daysAgo: 1, move: { move: 'cancel', reason: 'Podruhé.' } },
    ],
  }),
  cancelled('Tiskárna', 55),
]

describe('the archive of a board', () => {
  let opened: OpenDatabase
  let boardIds: Record<'plna' | 'redakce' | 'spolek' | 'uklid' | 'vybor', string>

  before(async () => {
    opened = openDatabase(':memory:')
    let { database } = opened
    await migrateDatabase(database)
    let marie = FAKE_ACCOUNTS.administrator
    await createAdministratorStore(database).seedFirst(marie.email, now())
    let people = createPeopleStore(database)
    await people.recordSignIn(marie.email, marie.name, now())
    let boards = createBoardStore(database)
    let owner = { email: marie.email, id: (await people.find(marie.email))!.id }
    let idOf = async (key: string, name: string) => {
      await boards.add(owner, { groupEmail: `${key}@vednemesicnik.test`, key, name }, now())
      return (await boards.findByKey(key))!.id
    }
    boardIds = {
      plna: await idOf('plna', 'Plná'),
      redakce: await idOf('redakce', 'Redakce'),
      spolek: await idOf('spolek', 'Spolek'),
      uklid: await idOf('uklid', 'Úklid'),
      vybor: await idOf('vybor', 'Výbor'),
    }
    await seedTasks(database, 'spolek', TASKS)
    await seedTasks(database, 'redakce', [
      cancelled('Starší', 20),
      task('Zavolat dárcům', { deleted: { by: 'marie', daysAgo: 10, reason: 'První.\nDruhý.' } }),
      cancelled('Jiná nástěnka', 2),
    ])
    await seedTasks(database, 'uklid', [
      task('Omyl', { deleted: { by: 'marie', daysAgo: 1, reason: 'Přidáno omylem.' } }),
    ])
    await seedTasks(
      database,
      'plna',
      Array.from({ length: 21 }, (_, index) => cancelled(`Úkol ${index + 1}`, 30 - index)),
    )
  })

  after(() => opened.close())

  function archive(board: keyof typeof boardIds, request: Partial<ArchiveRequest> = {}) {
    return createTaskStore(opened.database).listArchived(boardIds[board], {
      doneSince: doneShownSince(pragueDay(now())),
      page: 1,
      query: '',
      ...request,
    })
  }

  /** The rows of the tasks themselves, without what is left of the deleted ones. */
  function tasksOf({ rows }: ArchivePart): ArchivedTask[] {
    return rows.filter((row) => row.state !== 'deleted')
  }

  it('holds the cancelled and the long finished tasks, the newest first', async () => {
    let part = await archive('spolek')
    assert.deepEqual(
      tasksOf(part).map(({ number, state, text, title }) => ({ number, state, text, title })),
      [
        { number: 4, state: 'cancelled', text: 'Podruhé.', title: 'Autobus' },
        { number: 3, state: 'done', text: 'Vytištěno.', title: 'Tisk plakátů' },
        { number: 5, state: 'cancelled', text: null, title: 'Tiskárna' },
      ],
    )
    assert.equal(part.found, 3)
    assert.equal(part.pages, 1)
  })

  it('names who has a finished task, and who had a cancelled one when it was cancelled', async () => {
    let tasks = tasksOf(await archive('spolek'))
    assert.deepEqual(
      tasks.map(({ solvers }) => solvers),
      [
        ['Eliška Procházková', FAKE_ACCOUNTS.editor.name],
        ['Eliška Procházková', FAKE_ACCOUNTS.editor.name],
        [],
      ],
    )
  })

  it('takes a finished task over from the board on the day the board leaves it', async () => {
    let { database } = opened
    let store = createTaskStore(database)
    let { at } = tasksOf(await archive('spolek'))[1]!
    let left = doneShownSince(pragueDay(at).add({ days: 31 }))
    let kept = doneShownSince(pragueDay(at).add({ days: 30 }))
    let isArchived = async (doneSince: Temporal.Instant) =>
      tasksOf(await archive('spolek', { doneSince })).some(({ number }) => number === 3)
    let isOnBoard = async (doneSince: Temporal.Instant) =>
      (await store.listOnBoard(boardIds.spolek, doneSince)).some(({ number }) => number === 3)
    assert.deepEqual([await isOnBoard(kept), await isArchived(kept)], [true, false])
    assert.deepEqual([await isOnBoard(left), await isArchived(left)], [false, true])
  })

  it('is searched by title, whatever the case and the diacritics', async () => {
    let titles = async (query: string) =>
      tasksOf(await archive('spolek', { query })).map(({ title }) => title)
    assert.deepEqual(await titles('TISK'), ['Tisk plakátů', 'Tiskárna'])
    assert.deepEqual(await titles('plakatu'), ['Tisk plakátů'])
    assert.deepEqual(await titles('nedávno'), [])
    /* Only the title is searched. */
    assert.deepEqual(await titles('vytištěno'), [])
  })

  it('says what a search that finds nothing left out', async () => {
    let nothing = { found: 0, page: 1, pages: 1, rows: [] }
    assert.deepEqual(await archive('spolek', { query: 'nic' }), {
      ...nothing,
      hasDeleted: false,
      hasDoneOnBoard: true,
      hasTasks: true,
    })
    assert.deepEqual(await archive('vybor'), {
      ...nothing,
      hasDeleted: false,
      hasDoneOnBoard: false,
      hasTasks: false,
    })
  })

  it('has a line of a deleted task by the day it was deleted, with the reason whole', async () => {
    let part = await archive('redakce')
    assert.deepEqual(
      part.rows.map(({ number, state }) => [number, state]),
      [
        [3, 'cancelled'],
        [2, 'deleted'],
        [1, 'cancelled'],
      ],
    )
    let { at, ...line } = part.rows[1]!
    assert.deepEqual(line, {
      deletedBy: FAKE_ACCOUNTS.administrator.name,
      number: 2,
      state: 'deleted',
      text: 'První.\nDruhý.',
    })
    assert.equal(pragueDay(at).toString(), pragueDay(now()).subtract({ days: 10 }).toString())
    assert.deepEqual([part.found, part.hasDeleted], [3, true])
  })

  it('leaves the deleted tasks out of a search, and is not searched when it has no other', async () => {
    for (let query of ['zavolat', '2']) {
      let { found, hasDeleted, hasTasks } = await archive('redakce', { query })
      assert.deepEqual(
        { found, hasDeleted, hasTasks },
        { found: 0, hasDeleted: true, hasTasks: true },
      )
    }
    let { found, hasTasks } = await archive('uklid', { query: 'cokoli' })
    assert.deepEqual({ found, hasTasks }, { found: 1, hasTasks: false })
  })

  it('comes in pages of 20, a page past the last being the last', async () => {
    let first = await archive('plna')
    assert.equal(first.rows.length, 20)
    assert.equal(tasksOf(first)[0]!.title, 'Úkol 21')
    assert.deepEqual([first.found, first.pages], [21, 2])
    let last = await archive('plna', { page: 9 })
    assert.equal(last.page, 2)
    assert.deepEqual(
      tasksOf(last).map(({ title }) => title),
      ['Úkol 1'],
    )
  })
})
