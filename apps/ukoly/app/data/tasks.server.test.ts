import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { type BoardStore, createBoardStore } from './boards.server.ts'
import { stamp } from '../domain/time.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'
import { boards as boardsTable, taskEvents, tasks as tasksTable } from './schema.generated.ts'
import { recordTaskEvent } from './task-events.server.ts'
import { createTaskStore, type TaskDraft, type TaskStore } from './tasks.server.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'

/** A form filled in with a title alone, but for `changes`; each its own form. */
function draft(changes: Partial<TaskDraft> = {}): TaskDraft {
  return {
    description: null,
    dueOn: null,
    formKey: newKey(),
    isReady: false,
    links: [],
    title: 'Zaplatit doménu',
    ...changes,
  }
}

let opened: OpenDatabase
let boards: BoardStore
let tasks: TaskStore
let marieId: string
let janaId: string
let spolek: string
let redakce: string

/** How many tasks there are, on every board. */
async function count(): Promise<number> {
  let rows = await opened.database.findMany(tasksTable)
  return rows.length
}

/** What a test edits the task of `addDomain()` to, an hour later. */
const EDITED = {
  description: 'Do konce roku.',
  dueOn: '2026-12-31',
  links: [{ label: null, url: 'https://web.external.test/b' }],
  title: 'Prodloužit doménu',
}
const LATER = AT.add({ hours: 1 })

/** Adds a task with one link to _Spolek_ as Marie, and answers with its `id`. */
async function addDomain(): Promise<string> {
  let links = [{ label: 'Tabulka', url: 'https://web.external.test/a' }]
  await tasks.add(marieId, spolek, draft({ links }), AT)
  return (await tasks.find(spolek, 1))!.id
}

describe('the task store', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    await createAdministratorStore(opened.database).seedFirst(MARIE, AT)
    let people = createPeopleStore(opened.database)
    await people.recordSignIn(MARIE, 'Marie Horáková', AT)
    await people.recordSignIn(JANA, '', AT)
    marieId = (await people.find(MARIE))!.id
    janaId = (await people.find(JANA))!.id
    boards = createBoardStore(opened.database)
    tasks = createTaskStore(opened.database)
    let marie = { email: MARIE, id: marieId }
    let group = 'vednemesicnik.test'
    await boards.add(marie, { groupEmail: `vsichni@${group}`, key: 'spolek', name: 'Spolek' }, AT)
    await boards.add(marie, { groupEmail: `redakce@${group}`, key: 'redakce', name: 'Redakce' }, AT)
    spolek = (await boards.findByKey('spolek'))!.id
    redakce = (await boards.findByKey('redakce'))!.id
  })

  after(async () => {
    await opened?.close()
  })

  it('reads a task back with everything it was added with, and the event of it', async () => {
    let links = [
      { label: 'Tabulka', url: 'https://web.external.test/a' },
      { label: null, url: 'https://web.external.test/b' },
    ]
    let added = await tasks.add(
      marieId,
      spolek,
      draft({ description: 'Do konce roku.', dueOn: '2026-12-31', isReady: true, links }),
      AT,
    )
    assert.deepEqual(added, { number: 1, ok: true })

    let task = await tasks.find(spolek, 1)
    assert.equal(task?.title, 'Zaplatit doménu')
    assert.equal(task?.description, 'Do konce roku.')
    assert.equal(task?.dueOn?.toString(), '2026-12-31')
    assert.equal(task?.state, 'ready')
    assert.equal(task?.stateSince.toString(), AT.toString())
    assert.equal(task?.addedBy, 'Marie Horáková')
    assert.equal(task?.version, 1)
    assert.deepEqual(task?.links, links)
    assert.deepEqual(task?.solvers, [])
    assert.deepEqual(
      task?.history.map(({ by, detail, kind }) => ({ by, detail, kind })),
      [{ by: 'Marie Horáková', detail: { isReady: true }, kind: 'created' }],
    )
  })

  it('numbers the tasks of each board by themselves, also when they are added at once', async () => {
    let added = await Promise.all([
      ...Array.from({ length: 5 }, () => tasks.add(marieId, spolek, draft(), AT)),
      tasks.add(marieId, redakce, draft(), AT),
    ])

    assert.deepEqual(
      added.map((result) => result.ok && result.number),
      [1, 2, 3, 4, 5, 1],
    )
    assert.deepEqual(
      [...(await tasks.countByBoard())].sort(),
      [
        [spolek, 5],
        [redakce, 1],
      ].sort(),
    )
  })

  it('adds one task for a form sent twice, and another for other words, another person or board', async () => {
    let form = draft()
    let added = await Promise.all([
      tasks.add(marieId, spolek, form, AT),
      tasks.add(marieId, spolek, form, AT),
    ])
    assert.deepEqual(added, [
      { number: 1, ok: true },
      { number: 1, ok: true },
    ])
    assert.equal(await count(), 1)
    assert.equal((await opened.database.find(boardsTable, spolek))?.next_number, 2)

    assert.deepEqual(await tasks.add(janaId, spolek, form, AT), { number: 2, ok: true })
    /* The browser's Back, the form written over and sent. */
    let writtenOver = { ...form, title: 'Prodloužit hosting' }
    assert.deepEqual(await tasks.add(marieId, spolek, writtenOver, AT), { number: 3, ok: true })
    assert.deepEqual(await tasks.add(marieId, redakce, form, AT), { number: 1, ok: true })
  })

  it('never gives a number again once its task is gone', async () => {
    await tasks.add(marieId, spolek, draft(), AT)
    await opened.database.deleteMany(tasksTable, { where: { board_id: spolek } })

    assert.deepEqual(await tasks.add(marieId, spolek, draft(), AT), { number: 2, ok: true })
    assert.equal(await tasks.find(spolek, 1), null)
  })

  it('puts a task at the end of its own column', async () => {
    await tasks.add(marieId, spolek, draft(), AT)
    await tasks.add(marieId, spolek, draft({ isReady: true }), AT)
    await tasks.add(marieId, spolek, draft(), AT)

    let rows = await opened.database.findMany(tasksTable, { orderBy: ['number', 'asc'] })
    assert.deepEqual(
      rows.map(({ position }) => position),
      [1, 1, 2],
    )
  })

  it('takes no task on a closed board, and does not use up a number', async () => {
    await boards.close(MARIE, 'spolek', AT)

    assert.deepEqual(await tasks.add(marieId, spolek, draft(), AT), { ok: false, reason: 'closed' })
    assert.equal(await count(), 0)
    assert.equal((await opened.database.find(boardsTable, spolek))?.next_number, 1)
  })

  it('keeps neither the task nor its number when its event cannot be written', async () => {
    await opened.database.exec(
      sql`CREATE TRIGGER no_events BEFORE INSERT ON task_events BEGIN SELECT RAISE(ABORT, 'no'); END`,
    )

    await assert.rejects(tasks.add(marieId, spolek, draft(), AT))
    assert.equal(await count(), 0)
    assert.equal((await opened.database.find(boardsTable, spolek))?.next_number, 1)
  })

  it('finds no task of another board under its number', async () => {
    await tasks.add(marieId, spolek, draft(), AT)

    assert.equal(await tasks.find(redakce, 1), null)
    assert.equal(await tasks.find(spolek, 2), null)
  })

  it('counts a task in the backlog since it last came there', async () => {
    let later = AT.add({ hours: 5 })
    await tasks.add(marieId, spolek, draft({ isReady: true }), AT)
    let { id } = (await tasks.find(spolek, 1))!
    await opened.database.update(tasksTable, id, { ready_at: null })
    let detail = { solverIds: [janaId, marieId] }
    await recordTaskEvent(opened.database, id, marieId, { detail, kind: 'backlogged' }, later)

    let task = await tasks.find(spolek, 1)
    assert.equal(task?.state, 'backlog')
    assert.equal(task?.stateSince.toString(), later.toString())
    assert.deepEqual(task?.history[0]?.lostBy, [JANA, 'Marie Horáková'])
  })

  it('takes its links and its history with it when a task is deleted', async () => {
    let links = [{ label: null, url: 'https://web.external.test/a' }]
    await tasks.add(marieId, spolek, draft({ links }), AT)
    await opened.database.deleteMany(tasksTable, { where: { board_id: spolek } })

    assert.deepEqual(await opened.database.findMany(taskEvents), [])
  })

  let refusals: Record<string, Partial<Record<string, number | string | null>>> = {
    'a finished task nobody started': { done_at: '2026-12-17T10:00:00.000Z' },
    'a finished task that is also cancelled': {
      cancelled_at: '2026-12-17T10:00:00.000Z',
      done_at: '2026-12-17T10:00:00.000Z',
      position: null,
      ready_at: '2026-12-17T10:00:00.000Z',
      started_at: '2026-12-17T10:00:00.000Z',
    },
    'a place in the order of a cancelled task': { cancelled_at: '2026-12-17T10:00:00.000Z' },
    'a reason of a task that is not cancelled': { cancel_reason: 'Důvod' },
    'a result of a task that is not done': { done_note: 'Výsledek' },
    'a started task that was never ready': {
      position: null,
      started_at: '2026-12-17T10:00:00.000Z',
    },
    'a task to be done without a place in its column': { position: null },
  }

  for (let [name, change] of Object.entries(refusals)) {
    it(`cannot hold ${name}`, async () => {
      await tasks.add(marieId, spolek, draft(), AT)
      let { id } = (await tasks.find(spolek, 1))!
      let error = await opened.database.update(tasksTable, id, change).then(
        () => null,
        (reason: unknown) => reason,
      )
      assert.ok(error instanceof Error)
      assert.match(String(error.cause), /CHECK constraint failed/)
    })
  }

  it('writes an edited task over, raises its version and keeps what it replaced', async () => {
    let id = await addDomain()
    assert.deepEqual(await tasks.edit(janaId, id, 1, EDITED, LATER), { isChanged: true, ok: true })

    let task = await tasks.find(spolek, 1)
    assert.equal(task?.title, 'Prodloužit doménu')
    assert.equal(task?.description, 'Do konce roku.')
    assert.equal(task?.dueOn?.toString(), '2026-12-31')
    assert.deepEqual(task?.links, EDITED.links)
    assert.equal(task?.version, 2)
    assert.equal(task?.addedBy, 'Marie Horáková')
    let [edited, created] = task!.history
    assert.equal(created?.kind, 'created')
    assert.equal(edited?.by, JANA)
    assert.deepEqual(edited?.detail, {
      changed: ['title', 'description', 'links', 'deadline'],
      deadline: { from: null, to: '2026-12-31' },
      previous: { description: null, title: 'Zaplatit doménu' },
    })
  })

  it('refuses an edit of a version somebody changed first, and overwrites nothing', async () => {
    let id = await addDomain()
    let edits = await Promise.all([
      tasks.edit(janaId, id, 1, EDITED, LATER),
      tasks.edit(marieId, id, 1, { ...EDITED, title: 'Jiný název' }, LATER),
    ])
    assert.deepEqual(edits, [
      { isChanged: true, ok: true },
      { ok: false, reason: 'changed' },
    ])
    let task = await tasks.find(spolek, 1)
    assert.equal(task?.title, 'Prodloužit doménu')
    assert.equal(task?.history.length, 2)
  })

  it('writes nothing for an edit the task holds already, also when sent twice', async () => {
    let id = await addDomain()
    await tasks.edit(janaId, id, 1, EDITED, LATER)
    assert.deepEqual(await tasks.edit(janaId, id, 1, EDITED, LATER), { isChanged: false, ok: true })
    let task = await tasks.find(spolek, 1)
    assert.equal(task?.version, 2)
    assert.equal(task?.history.length, 2)
  })

  it('refuses an edit of a cancelled task, on a closed board and of one that is gone', async () => {
    let id = await addDomain()
    let refusal = async () => {
      let edited = await tasks.edit(janaId, id, 1, EDITED, LATER)
      return edited.ok ? null : edited.reason
    }
    await opened.database.update(tasksTable, id, { cancelled_at: stamp(AT), position: null })
    assert.equal(await refusal(), 'cancelled')
    await boards.close(MARIE, 'spolek', AT)
    assert.equal(await refusal(), 'closed')
    await opened.database.deleteMany(tasksTable, { where: { id } })
    assert.equal(await refusal(), 'missing')
  })

  it('leaves a task as it was when the event of its edit cannot be written', async () => {
    let id = await addDomain()
    await opened.database.exec(
      sql`CREATE TRIGGER no_events BEFORE INSERT ON task_events BEGIN SELECT RAISE(ABORT, 'no'); END`,
    )
    await assert.rejects(tasks.edit(janaId, id, 1, EDITED, LATER))
    let task = await tasks.find(spolek, 1)
    assert.equal(task?.title, 'Zaplatit doménu')
    assert.equal(task?.version, 1)
    assert.equal(task?.links[0]?.label, 'Tabulka')
  })
})
