import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { after, before, describe, it } from 'remix/test'

import { isFree } from '../domain/board-columns.ts'
import { now } from '../domain/time.ts'
import { FAKE_ACCOUNTS } from '../fake-people.ts'
import { seedTasks, SPOLEK_TASKS } from '../seed-tasks.server.ts'
import { createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'
import { createTaskStore } from './tasks.server.ts'

describe('what waits on a board', () => {
  let opened: OpenDatabase
  let spolek: string
  let empty: string

  before(async () => {
    opened = openDatabase(':memory:')
    let { database } = opened
    await migrateDatabase(database)
    let marie = FAKE_ACCOUNTS.administrator
    await createAdministratorStore(database).seedFirst(marie.email, now())
    let people = createPeopleStore(database)
    await people.recordSignIn(marie.email, marie.name, now())
    let owner = { email: marie.email, id: (await people.find(marie.email))!.id }
    let boards = createBoardStore(database)
    let idOf = async (key: string, name: string) => {
      await boards.add(owner, { groupEmail: `${key}@vednemesicnik.test`, key, name }, now())
      return (await boards.findByKey(key))!.id
    }
    spolek = await idOf('spolek', 'Spolek')
    empty = await idOf('redakce', 'Redakce')
    await seedTasks(database, 'spolek', SPOLEK_TASKS)
  })

  after(() => opened.close())

  it('counts the tasks the board shows in its columns, the free ones as isFree() tells', async () => {
    let store = createTaskStore(opened.database)
    let shown = await store.listOnBoard(spolek, now())
    let inState = (state: string) => shown.filter((task) => task.state === state).length
    let expected = {
      backlog: inState('backlog'),
      free: shown.filter(isFree).length,
      ready: inState('ready'),
      started: inState('started'),
    }

    assert.deepEqual((await store.countOpen([spolek])).get(spolek), expected)
    for (let count of Object.values(expected)) assert.ok(count > 0)
    assert.ok(expected.free < expected.ready)
  })

  it('has zeros for a board without a task, and answers of the boards asked about alone', async () => {
    let store = createTaskStore(opened.database)
    let counts = await store.countOpen([empty])
    assert.deepEqual([...counts], [[empty, { backlog: 0, free: 0, ready: 0, started: 0 }]])
    assert.equal((await store.countOpen([])).size, 0)
  })
})
