import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { sql } from 'remix/data-table'
import { after, before, describe, it } from 'remix/test'

import { now, pragueDay } from '../domain/time.ts'
import { doneShownSince } from '../domain/done-period.ts'
import { FAKE_ACCOUNTS } from '../fake-people.ts'
import { type SeededTask, seedTasks, workOf } from '../seed-tasks.server.ts'
import { createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'
import { createTaskStore } from './tasks.server.ts'

/** A task with nothing but what its state takes. */
function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 50, title, ...changes }
}

let ready = { isReady: true }

const TASKS: readonly SeededTask[] = [
  task('Zásobník první'),
  task('K řešení první', {
    ...ready,
    dueInDays: 3,
    steps: [
      { by: 'tomas', daysAgo: 2, move: 'take' },
      { by: 'jana', daysAgo: 5, move: 'take' },
    ],
  }),
  task('Zásobník druhý'),
  task('Začatý dřív', { steps: workOf('marie', { started: 9, taken: 49 }) }),
  task('Začatý později', { steps: workOf('marie', { started: 2, taken: 49 }) }),
  task('Zrušený', {
    ...ready,
    steps: [{ by: 'marie', daysAgo: 1, move: { move: 'cancel', reason: null } }],
  }),
  task('Hotový dávno', { steps: workOf('marie', { done: 32, started: 48, taken: 49 }) }),
  task('Hotový dřív', { steps: workOf('marie', { done: 20, started: 1, taken: 49 }) }),
  task('Hotový později', { steps: workOf('marie', { done: 4, started: 40, taken: 49 }) }),
  task('K řešení druhý', ready),
  task('Zásobník třetí'),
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
    /* Places in no order of the numbers, up or down, as somebody has moved the tasks. */
    await database.exec(sql`UPDATE tasks SET position = -1
      WHERE title IN ('Zásobník druhý', 'K řešení druhý')`)
    await seedTasks(database, 'redakce', [task('Jiná nástěnka')])
  })

  after(() => opened.close())

  function listed() {
    return createTaskStore(opened.database).listOnBoard(
      boardIds.spolek,
      doneShownSince(pragueDay(now())),
    )
  }

  it('orders what people order by its place, and the rest from the newest', async () => {
    let titles = (state: string) =>
      listed().then((tasks) =>
        tasks.filter((shown) => shown.state === state).map(({ title }) => title),
      )
    assert.deepEqual(await titles('backlog'), [
      'Zásobník druhý',
      'Zásobník první',
      'Zásobník třetí',
    ])
    assert.deepEqual(await titles('ready'), ['K řešení druhý', 'K řešení první'])
    assert.deepEqual(await titles('started'), ['Začatý později', 'Začatý dřív'])
    assert.deepEqual(await titles('done'), ['Hotový později', 'Hotový dřív'])
  })

  it('leaves out a cancelled task, one finished before the period and another board’s', async () => {
    let titles = (await listed()).map(({ title }) => title)
    assert.equal(titles.length, 9)
    for (let absent of ['Zrušený', 'Hotový dávno', 'Jiná nástěnka']) {
      assert.equal(titles.includes(absent), false, absent)
    }
  })

  it('reads the solvers of each task in the order they took it on', async () => {
    let tasks = await listed()
    let { doneAt, dueOn, number, solvers, version } = tasks.find(
      ({ title }) => title === 'K řešení první',
    )!
    assert.deepEqual(
      solvers.map(({ name }) => name),
      ['Jana Nováková', 'Tomáš Dvořák'],
    )
    assert.equal(number, 2)
    /* Added, and taken on twice. */
    assert.equal(version, 3)
    assert.equal(doneAt, null)
    assert.ok(dueOn instanceof Temporal.PlainDate)
    assert.deepEqual(tasks.find(({ state }) => state === 'backlog')!.solvers, [])
  })
})
