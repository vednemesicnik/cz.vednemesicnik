import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { after, before, describe, it } from 'remix/test'

import type { MyTask } from '../domain/my-tasks.ts'
import { now, pragueDay } from '../domain/time.ts'
import { FAKE_ACCOUNTS } from '../fake-people.ts'
import { type SeededTask, seedTasks, workOf } from '../seed-tasks.server.ts'
import { createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'
import { createTaskStore } from './tasks.server.ts'

function task(title: string, steps: SeededTask['steps']): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 50, isReady: true, steps, title }
}

const TASKS: readonly SeededTask[] = [
  {
    ...task('Vzatý později', [
      { by: 'eliska', daysAgo: 8, move: 'take' },
      { by: 'jana', daysAgo: 2, move: 'take' },
    ]),
    dueInDays: 3,
  },
  task('Začatý', workOf('jana', { started: 4, taken: 9 })),
  task('Volný', []),
  task('Někoho jiného', workOf('tomas', { started: 4, taken: 9 })),
  task('Puštěný', [
    { by: 'jana', daysAgo: 9, move: 'take' },
    { by: 'jana', daysAgo: 8, move: 'let-go' },
  ]),
  task('Hotový', workOf('jana', { done: 1, started: 4, taken: 9 })),
  task('Zrušený', [
    { by: 'jana', daysAgo: 9, move: 'take' },
    { by: 'jana', daysAgo: 8, move: { move: 'cancel', reason: null } },
  ]),
]

describe('the tasks a person solves', () => {
  let opened: OpenDatabase
  let jana: string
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
    await seedTasks(database, 'redakce', [
      task('V redakci', [{ by: 'jana', daysAgo: 5, move: 'take' }]),
    ])
    jana = (await people.find(FAKE_ACCOUNTS.member.email))!.id
  })

  after(() => opened.close())

  function listed(...boards: (keyof typeof boardIds)[]): Promise<MyTask[]> {
    let ids = boards.map((key) => boardIds[key])
    return createTaskStore(opened.database).listOfSolver(jana, ids)
  }

  it('are neither done nor cancelled, on the boards asked about alone', async () => {
    let titles = async (...boards: (keyof typeof boardIds)[]) =>
      (await listed(...boards)).map(({ title }) => title)
    assert.deepEqual(await titles('redakce', 'spolek'), ['Začatý', 'V redakci', 'Vzatý později'])
    assert.deepEqual(await titles('redakce'), ['V redakci'])
    assert.deepEqual(await titles(), [])
  })

  it('come with their board, everybody who has them and when the person took them on', async () => {
    let [, later] = await listed('spolek')
    let { board, dueOn, number, solvers, state, takenAt } = later!
    assert.deepEqual(board, { key: 'spolek', name: 'Spolek' })
    assert.equal(number, 1)
    assert.equal(state, 'ready')
    assert.deepEqual(
      solvers.map(({ name }) => name),
      ['Eliška Procházková', 'Jana Nováková'],
    )
    let today = pragueDay(now())
    assert.equal(today.until(dueOn!).days, 3)
    assert.equal(Math.round(takenAt.until(now()).total('days')), 2)
  })
})
