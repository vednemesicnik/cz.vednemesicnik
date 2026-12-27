import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { type BoardStore, createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'
import { deleteExpiredTasks } from './retention.server.ts'
import type { MoveRequest } from './task-moves.server.ts'
import { createTaskStore, type Task, type TaskStore } from './tasks.server.ts'

/* 3:00 on 14 December 2029 in Prague, and the same hour three years before. */
const NIGHT = Temporal.Instant.from('2029-12-14T02:00:00Z')
const LIMIT = Temporal.Instant.from('2026-12-14T02:00:00Z')
const A_DAY_BEFORE = LIMIT.subtract({ hours: 24 })
const A_DAY_AFTER = LIMIT.add({ hours: 24 })
const LONG_AGO = LIMIT.subtract({ hours: 24 * 365 * 10 })
const MARIE = 'marie.horakova@vednemesicnik.test'

const TABLES = ['boards', 'deleted_tasks', 'solvers', 'task_events', 'task_links', 'tasks'] as const

describe('the retention of tasks and boards', () => {
  let opened: OpenDatabase
  let boards: BoardStore
  let tasks: TaskStore
  let marie: string

  beforeEach(async () => {
    opened = openDatabase(':memory:')
    let { database } = opened
    await migrateDatabase(database)
    await createAdministratorStore(database).seedFirst(MARIE, LONG_AGO)
    let people = createPeopleStore(database)
    await people.recordSignIn(MARIE, 'Marie Horáková', LONG_AGO)
    marie = (await people.find(MARIE))!.id
    boards = createBoardStore(database)
    tasks = createTaskStore(database)
    await addBoard('spolek')
  })

  afterEach(() => opened.close())

  async function addBoard(key: string): Promise<void> {
    let draft = { groupEmail: `${key}@vednemesicnik.test`, key, name: key }
    let added = await boards.add({ email: MARIE, id: marie }, draft, LONG_AGO)
    assert.deepEqual(added, { ok: true })
  }

  async function closeBoard(key: string, when: Temporal.Instant): Promise<void> {
    assert.deepEqual(await boards.close(MARIE, key, when), { ok: true })
  }

  async function read(title: string): Promise<Task> {
    let row = await opened.database.exec(
      `SELECT board_id, number FROM tasks WHERE title = '${title}'`,
    )
    let { board_id: boardId, number } = row.rows![0]!
    return (await tasks.find(String(boardId), Number(number)))!
  }

  /** Adds a ready task with a link, long ago. */
  async function add(title: string, key = 'spolek'): Promise<void> {
    let board = (await boards.findByKey(key))!.id
    let content = {
      description: null,
      dueOn: null,
      links: [{ label: null, url: 'https://external.test/podklady' }],
      title,
    }
    await tasks.add(marie, board, { ...content, formKey: newKey(), isReady: true }, LONG_AGO)
  }

  async function move(
    title: string,
    kind: 'backlog' | 'cancel' | 'finish' | 'reopen' | 'restore' | 'start' | 'take',
    when: Temporal.Instant,
  ): Promise<void> {
    let { id, version } = await read(title)
    let requests: Record<typeof kind, MoveRequest> = {
      backlog: { move: 'backlog', version },
      cancel: { move: 'cancel', reason: 'Není potřeba.', version },
      finish: { move: 'finish', result: 'Hotovo.', version },
      reopen: { move: 'reopen', version },
      restore: { move: 'restore', version },
      start: { move: 'start', version },
      take: { move: 'take' },
    }
    assert.equal((await tasks.move(marie, id, requests[kind], when)).ok, true, `${title}: ${kind}`)
  }

  async function addDone(title: string, when: Temporal.Instant, key?: string): Promise<void> {
    await add(title, key)
    await move(title, 'take', LONG_AGO)
    await move(title, 'start', LONG_AGO)
    await move(title, 'finish', when)
  }

  async function addCancelled(title: string, when: Temporal.Instant): Promise<void> {
    await add(title)
    await move(title, 'cancel', when)
  }

  /** Deletes a task as an administrator does, which leaves its line on the board. */
  async function addDeleted(title: string, key: string): Promise<void> {
    await add(title, key)
    let { id, version } = await read(title)
    let request = { reason: 'Přidáno omylem.', taskId: id, version }
    let deleted = await tasks.delete({ email: MARIE, id: marie }, request, LONG_AGO)
    assert.deepEqual(deleted, { ok: true })
  }

  async function titles(): Promise<unknown[]> {
    let result = await opened.database.exec('SELECT title FROM tasks ORDER BY title')
    return (result.rows ?? []).map((row) => row.title)
  }

  async function boardKeys(): Promise<string[]> {
    return (await boards.list()).map(({ key }) => key).sort()
  }

  async function counts(): Promise<Record<(typeof TABLES)[number], number>> {
    let counted = await Promise.all(
      TABLES.map(async (table) => {
        let result = await opened.database.exec(`SELECT count(*) AS count FROM ${table}`)
        return [table, Number(result.rows![0]!.count)]
      }),
    )
    return Object.fromEntries(counted)
  }

  it('deletes a task done or cancelled a day over three years ago, not a day under', async () => {
    await addDone('hotový přes', A_DAY_BEFORE)
    await addDone('hotový do', A_DAY_AFTER)
    await addCancelled('zrušený přes', A_DAY_BEFORE)
    await addCancelled('zrušený do', A_DAY_AFTER)
    await deleteExpiredTasks(opened.database, NIGHT)
    assert.deepEqual(await titles(), ['hotový do', 'zrušený do'])
  })

  it('deletes on the day three years later, whatever the hour', async () => {
    /* 23:59 on 14 December in Prague, and 0:01 on the 15th. */
    await addDone('ten den', Temporal.Instant.from('2026-12-14T22:59:00Z'))
    await addDone('den poté', Temporal.Instant.from('2026-12-14T23:01:00Z'))
    await deleteExpiredTasks(opened.database, NIGHT)
    assert.deepEqual(await titles(), ['den poté'])
  })

  it('takes the day of its run in Prague', async () => {
    await addDone('ten den', A_DAY_AFTER)
    /* 0:30 on 15 December in Prague, still the 14th in UTC. */
    await deleteExpiredTasks(opened.database, Temporal.Instant.from('2029-12-14T23:30:00Z'))
    assert.deepEqual(await titles(), [])
  })

  it('takes the links, the solvers and the history with the task, and no other task’s', async () => {
    await addDone('zůstane', A_DAY_AFTER)
    let kept = await counts()
    let task = await read('zůstane')
    await addDone('zmizí', A_DAY_BEFORE)
    await deleteExpiredTasks(opened.database, NIGHT)
    assert.deepEqual(await counts(), kept)
    assert.deepEqual([kept.solvers, kept.task_events, kept.task_links], [1, 4, 1])
    assert.deepEqual(await read('zůstane'), task)
  })

  it('never deletes an open task of an open board, however old', async () => {
    await add('v zásobníku')
    await move('v zásobníku', 'backlog', LONG_AGO)
    await add('k řešení')
    await add('rozpracovaný')
    await move('rozpracovaný', 'take', LONG_AGO)
    await move('rozpracovaný', 'start', LONG_AGO)
    await deleteExpiredTasks(opened.database, NIGHT)
    assert.deepEqual(await titles(), ['k řešení', 'rozpracovaný', 'v zásobníku'])
  })

  it('keeps a task that was restored or reopened, whenever it had ended', async () => {
    await addCancelled('obnovený', A_DAY_BEFORE)
    await move('obnovený', 'restore', A_DAY_BEFORE)
    await addDone('znovu otevřený', A_DAY_BEFORE)
    await move('znovu otevřený', 'reopen', A_DAY_BEFORE)
    await deleteExpiredTasks(opened.database, NIGHT)
    assert.deepEqual(await titles(), ['obnovený', 'znovu otevřený'])
  })

  it('deletes a board closed a day over three years ago with all it holds, not a day under', async () => {
    for (let [key, closedAt] of [
      ['grafika', A_DAY_BEFORE],
      ['web', A_DAY_AFTER],
    ] as const) {
      await addBoard(key)
      await add(`otevřený ${key}`, key)
      await addDone(`hotový ${key}`, closedAt, key)
      await addDeleted(`smazaný ${key}`, key)
      await closeBoard(key, closedAt)
    }
    await deleteExpiredTasks(opened.database, NIGHT)
    assert.deepEqual(await boardKeys(), ['spolek', 'web'])
    assert.deepEqual(await titles(), ['hotový web', 'otevřený web'])
    assert.equal((await counts()).deleted_tasks, 1)
  })

  it('deletes a task whose time was over before its closed board’s', async () => {
    await addDone('hotový dřív', A_DAY_BEFORE)
    await addDone('hotový později', A_DAY_AFTER)
    await closeBoard('spolek', A_DAY_AFTER)
    await deleteExpiredTasks(opened.database, NIGHT)
    assert.deepEqual(await titles(), ['hotový později'])
    assert.deepEqual(await boardKeys(), ['spolek'])
  })

  it('deletes a closed board with lines of deleted tasks alone, and one with nothing', async () => {
    await addBoard('grafika')
    await addDeleted('smazaný', 'grafika')
    await closeBoard('grafika', A_DAY_BEFORE)
    await addBoard('web')
    await closeBoard('web', A_DAY_BEFORE)
    await deleteExpiredTasks(opened.database, NIGHT)
    assert.deepEqual(await boardKeys(), ['spolek'])
    assert.equal((await counts()).deleted_tasks, 0)
  })

  it('keeps an open board and its lines of deleted tasks, however old', async () => {
    await addDeleted('smazaný', 'spolek')
    await deleteExpiredTasks(opened.database, NIGHT)
    assert.deepEqual(await boardKeys(), ['spolek'])
    assert.equal((await counts()).deleted_tasks, 1)
  })

  it('leaves the key of a deleted board free', async () => {
    await closeBoard('spolek', A_DAY_BEFORE)
    await deleteExpiredTasks(opened.database, NIGHT)
    await addBoard('spolek')
    assert.deepEqual(await boardKeys(), ['spolek'])
  })

  /* A reference without a cascade that the retention does not know would fail every run for good. */
  it('knows every reference to a board and a task in the schema', async () => {
    let result = await opened.database.exec(
      `SELECT keys."table" || ' < ' || tables.name || '.' || keys."from" || ' ' || keys.on_delete
          AS reference
        FROM sqlite_schema AS tables JOIN pragma_foreign_key_list(tables.name) AS keys
        WHERE tables.type = 'table' AND keys."table" IN ('boards', 'tasks')
        ORDER BY reference`,
    )
    assert.deepEqual(
      (result.rows ?? []).map(({ reference }) => reference),
      [
        'boards < deleted_tasks.board_id NO ACTION',
        'boards < tasks.board_id NO ACTION',
        'tasks < solvers.task_id CASCADE',
        'tasks < task_events.task_id CASCADE',
        'tasks < task_links.task_id CASCADE',
      ],
    )
  })
})
