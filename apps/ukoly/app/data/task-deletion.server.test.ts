import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { type BoardStore, createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'
import { deletedTasks } from './schema.generated.ts'
import { createTaskStore, type Task, type TaskStore } from './tasks.server.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')
const LATER = AT.add({ hours: 1 })
const EMAIL = 'marie.horakova@vednemesicnik.test'
const REASON = 'Přidáno omylem dvakrát.'

/** What the task holds, each in a place of its own, and none of it may stay in the files. */
const CONTENT = {
  description: 'popis-ke-smazani',
  earlierTitle: 'puvodni-nazev-ke-smazani',
  label: 'popisek-ke-smazani',
  result: 'vysledek-ke-smazani',
  title: 'nazev-ke-smazani',
  url: 'https://external.test/odkaz-ke-smazani',
}

describe('deleting a task', () => {
  let directory: string
  let opened: OpenDatabase
  let boards: BoardStore
  let tasks: TaskStore
  let board: string
  let marie: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'ukoly-deletion-'))
    opened = openDatabase(join(directory, 'ukoly.sqlite'))
    let { database } = opened
    await migrateDatabase(database)
    await createAdministratorStore(database).seedFirst(EMAIL, AT)
    let people = createPeopleStore(database)
    await people.recordSignIn(EMAIL, 'Marie Horáková', AT)
    marie = (await people.find(EMAIL))!.id
    boards = createBoardStore(database)
    tasks = createTaskStore(database)
    await boards.add(
      { email: EMAIL, id: marie },
      { groupEmail: 'vsichni@vednemesicnik.test', key: 'spolek', name: 'Spolek' },
      AT,
    )
    board = (await boards.findByKey('spolek'))!.id
  })

  afterEach(async () => {
    await opened.close()
    await rm(directory, { recursive: true })
  })

  async function add(title: string): Promise<Task> {
    let content = {
      description: CONTENT.description,
      dueOn: null,
      links: [{ label: CONTENT.label, url: CONTENT.url }],
      title,
    }
    let added = await tasks.add(marie, board, { ...content, formKey: newKey(), isReady: true }, AT)
    return (await tasks.find(board, added.ok ? added.number : 0))!
  }

  /** A finished task that was once named otherwise, with something in every table. */
  async function addFinished(): Promise<Task> {
    let { id, number } = await add(CONTENT.earlierTitle)
    let { description, label, title, url } = CONTENT
    await tasks.edit(marie, id, 1, { description, dueOn: null, links: [{ label, url }], title }, AT)
    await tasks.move(marie, id, { move: 'take' }, AT)
    await tasks.move(marie, id, { move: 'start', version: 3 }, AT)
    await tasks.move(marie, id, { move: 'finish', result: CONTENT.result, version: 4 }, AT)
    return (await tasks.find(board, number))!
  }

  function remove({ id, version }: Task, changes: { version?: number } = {}) {
    return tasks.delete(
      { email: EMAIL, id: marie },
      { reason: REASON, taskId: id, version, ...changes },
      LATER,
    )
  }

  async function lines() {
    let result = await opened.database.exec(sql`SELECT * FROM deleted_tasks`)
    return readTableRows(deletedTasks, result).map((row) => ({
      board_id: row.board_id,
      deleted_at: row.deleted_at,
      deleted_by: row.deleted_by,
      number: row.number,
      reason: row.reason,
    }))
  }

  async function countOf(table: 'solvers' | 'task_events' | 'task_links' | 'tasks') {
    let result = await opened.database.exec(`SELECT count(*) AS count FROM ${table}`)
    return Number(result.rows![0]!.count)
  }

  it('leaves its number, who deleted it, when and why, and no other row', async () => {
    let task = await addFinished()
    assert.deepEqual(await remove(task), { ok: true })
    assert.equal(await tasks.find(board, task.number), null)
    assert.deepEqual(await lines(), [
      {
        board_id: board,
        deleted_at: '2026-12-17T11:00:00.000Z',
        deleted_by: marie,
        number: task.number,
        reason: REASON,
      },
    ])
    for (let table of ['tasks', 'solvers', 'task_links', 'task_events'] as const) {
      assert.equal(await countOf(table), 0, table)
    }
  })

  it('leaves nothing of its content in the files of the database', async () => {
    let task = await addFinished()
    let holds = async (text: string) => {
      let files = await readdir(directory)
      let contents = await Promise.all(files.map((file) => readFile(join(directory, file))))
      return contents.some((bytes) => bytes.includes(text))
    }
    for (let [name, text] of Object.entries(CONTENT)) assert.equal(await holds(text), true, name)
    await remove(task)
    for (let [name, text] of Object.entries(CONTENT)) assert.equal(await holds(text), false, name)
    assert.equal(await holds(REASON), true)
  })

  it('leaves the other tasks and gives its number to none', async () => {
    let kept = await add('Zůstane')
    let task = await add('Zmizí')
    await remove(task)
    assert.equal((await tasks.find(board, kept.number))!.links.length, 1)
    assert.equal((await add('Další')).number, task.number + 1)
  })

  it('knows who deleted a number, and that nobody deleted another', async () => {
    let task = await add('Zmizí')
    assert.equal(await tasks.whoDeleted(board, task.number), null)
    await remove(task)
    assert.equal(await tasks.whoDeleted(board, task.number), marie)
    assert.equal(await tasks.whoDeleted(board, 99), null)
  })

  it('is refused for a task somebody changed first', async () => {
    let task = await add('Zůstane')
    assert.deepEqual(await remove(task, { version: 7 }), { ok: false, reason: 'changed' })
    assert.deepEqual(await lines(), [])
    assert.equal((await tasks.find(board, task.number))!.title, 'Zůstane')
  })

  it('is refused on a closed board', async () => {
    let task = await add('Zůstane')
    assert.equal((await boards.close(EMAIL, 'spolek', LATER)).ok, true)
    assert.deepEqual(await remove(task), { ok: false, reason: 'closed' })
    assert.deepEqual(await lines(), [])
  })

  it('is refused to somebody who stopped administering meanwhile', async () => {
    let task = await add('Zůstane')
    let request = { reason: REASON, taskId: task.id, version: task.version }
    let former = { email: 'jana.novakova@vednemesicnik.test', id: marie }
    assert.deepEqual(await tasks.delete(former, request, LATER), { ok: false, reason: 'not-admin' })
    assert.notEqual(await tasks.find(board, task.number), null)
    assert.deepEqual(await lines(), [])
  })

  it('is refused for a task that is gone, and made once by two sent at once', async () => {
    let task = await add('Zmizí')
    assert.deepEqual(await Promise.all([remove(task), remove(task)]), [
      { ok: true },
      { ok: false, reason: 'missing' },
    ])
    assert.equal((await lines()).length, 1)
  })
})
