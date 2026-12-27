import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { after, before, describe, it } from 'remix/test'

import { now } from '../domain/time.ts'
import { FAKE_ACCOUNTS } from '../fake-people.ts'
import { type SeededTask, seedTasks } from '../seed-tasks.server.ts'
import { createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'
import { createTaskStore } from './tasks.server.ts'

/** A task with nothing but what its state takes. */
function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 50, title, ...changes }
}

let ready = { isReady: true, readyDaysAgo: 49 }

const TASKS: readonly SeededTask[] = [
  task('Zásobník první'),
  task('K řešení první', {
    ...ready,
    dueInDays: 3,
    solvers: [
      { daysAgo: 2, who: 'tomas' },
      { daysAgo: 5, who: 'jana' },
    ],
  }),
  task('Zásobník druhý'),
  task('Začatý dřív', { readyDaysAgo: 49, startedDaysAgo: 9 }),
  task('Začatý později', { readyDaysAgo: 49, startedDaysAgo: 2 }),
  task('Zrušený', { ...ready, cancelled: { daysAgo: 1, reason: null } }),
  task('Hotový dávno', {
    done: { daysAgo: 31, result: null },
    readyDaysAgo: 49,
    startedDaysAgo: 48,
  }),
  task('Hotový dřív', { done: { daysAgo: 20, result: null }, readyDaysAgo: 49, startedDaysAgo: 1 }),
  task('Hotový později', {
    done: { daysAgo: 4, result: null },
    readyDaysAgo: 49,
    startedDaysAgo: 40,
  }),
]

describe('the tasks a board shows', () => {
  let opened: OpenDatabase
  let boardIds: Record<'redakce' | 'spolek', string>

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
      redakce: await idOf('redakce', 'Redakce'),
      spolek: await idOf('spolek', 'Spolek'),
    }
    await seedTasks(database, 'spolek', TASKS)
    await seedTasks(database, 'redakce', [task('Jiná nástěnka')])
  })

  after(() => opened.close())

  function listed() {
    return createTaskStore(opened.database).listOnBoard(
      boardIds.spolek,
      now().subtract({ hours: 24 * 30 }),
    )
  }

  it('orders what people order by its place, and the rest from the newest', async () => {
    let titles = (state: string) =>
      listed().then((tasks) =>
        tasks.filter((shown) => shown.state === state).map(({ title }) => title),
      )
    assert.deepEqual(await titles('backlog'), ['Zásobník první', 'Zásobník druhý'])
    assert.deepEqual(await titles('ready'), ['K řešení první'])
    assert.deepEqual(await titles('started'), ['Začatý později', 'Začatý dřív'])
    assert.deepEqual(await titles('done'), ['Hotový později', 'Hotový dřív'])
  })

  it('leaves out a cancelled task, one finished before the period and another board’s', async () => {
    let titles = (await listed()).map(({ title }) => title)
    assert.equal(titles.length, 7)
    for (let absent of ['Zrušený', 'Hotový dávno', 'Jiná nástěnka']) {
      assert.equal(titles.includes(absent), false, absent)
    }
  })

  it('reads the solvers of each task in the order they took it on', async () => {
    let tasks = await listed()
    let { doneAt, dueOn, number, solvers } = tasks.find(({ state }) => state === 'ready')!
    assert.deepEqual(
      solvers.map(({ name }) => name),
      ['Jana Nováková', 'Tomáš Dvořák'],
    )
    assert.equal(number, 2)
    assert.equal(doneAt, null)
    assert.ok(dueOn instanceof Temporal.PlainDate)
    assert.deepEqual(tasks.find(({ state }) => state === 'backlog')!.solvers, [])
  })
})
