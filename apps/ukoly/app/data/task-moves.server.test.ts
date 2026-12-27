import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { type BoardStore, createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'
import type { MoveRequest } from './task-moves.server.ts'
import { createTaskStore, type Task, type TaskStore } from './tasks.server.ts'

const AT = Temporal.Instant.from('2026-12-17T10:00:00Z')

/** `AT` and this many hours. */
function hours(count: number): Temporal.Instant {
  return AT.add({ hours: count })
}

let opened: OpenDatabase
let boards: BoardStore
let tasks: TaskStore
let board: string
let marie: string
let jana: string

async function add(title: string, isReady = false): Promise<string> {
  let added = await tasks.add(
    marie,
    board,
    { description: null, dueOn: null, formKey: newKey(), isReady, links: [], title },
    AT,
  )
  return (await tasks.find(board, added.ok ? added.number : 0))!.id
}

async function read(id: string): Promise<Task> {
  let row = (await opened.database.exec(sql`SELECT number FROM tasks WHERE id = ${id}`)).rows![0]!
  return (await tasks.find(board, Number(row.number)))!
}

/** A move without the version, or on one that is not the task's. */
type Step = MoveRequest['move'] | (Partial<MoveRequest> & { move: MoveRequest['move'] })

/** Makes a move as somebody who has just read the task, unless the step names another version. */
async function move(actor: string, id: string, step: Step, when = hours(1)) {
  let { version } = await read(id)
  let request = {
    reason: null,
    result: null,
    version,
    ...(typeof step === 'string' ? { move: step } : step),
  } as MoveRequest
  if (request.move === 'take' || request.move === 'let-go') request = { move: request.move }
  return tasks.move(actor, id, request, when)
}

async function moveAll(id: string, steps: readonly [actor: string, step: Step][]): Promise<void> {
  for (let [actor, step] of steps) assert.equal((await move(actor, id, step)).ok, true)
}

async function titles(state: string): Promise<string[]> {
  let shown = await tasks.listOnBoard(board, AT)
  return shown.filter((task) => task.state === state).map(({ title }) => title)
}

function solverIds(task: Task): string[] {
  return task.solvers.map(({ id }) => id)
}

function kinds(task: Task): string[] {
  return task.history.map(({ kind }) => kind).toReversed()
}

const CHANGED = { ok: false, reason: 'changed' }

describe('a move of a task', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    let { database } = opened
    await migrateDatabase(database)
    let email = 'marie.horakova@vednemesicnik.test'
    await createAdministratorStore(database).seedFirst(email, AT)
    let people = createPeopleStore(database)
    await people.recordSignIn(email, 'Marie Horáková', AT)
    await people.recordSignIn('jana.novakova@vednemesicnik.test', 'Jana Nováková', AT)
    marie = (await people.find(email))!.id
    jana = (await people.find('jana.novakova@vednemesicnik.test'))!.id
    boards = createBoardStore(database)
    tasks = createTaskStore(database)
    await boards.add(
      { email, id: marie },
      { groupEmail: 'vsichni@vednemesicnik.test', key: 'spolek', name: 'Spolek' },
      AT,
    )
    board = (await boards.findByKey('spolek'))!.id
  })

  after(async () => {
    await opened?.close()
  })

  it('takes a task from the backlog to the end of K řešení, with one event', async () => {
    await add('První', true)
    let id = await add('Doména')
    let taken = await move(jana, id, 'take')
    assert.deepEqual(taken, { isBack: false, ok: true, solverCount: 1, version: 2, wasMade: true })
    let task = await read(id)
    assert.equal(task.state, 'ready')
    assert.equal(task.stateSince.toString(), hours(1).toString())
    assert.deepEqual(solverIds(task), [jana])
    assert.deepEqual(kinds(task), ['created', 'taken'])
    assert.deepEqual(await titles('ready'), ['První', 'Doména'])
  })

  it('lets two people take a task at once, and says nothing new of one who has it', async () => {
    let id = await add('Doména', true)
    let both = await Promise.all([
      tasks.move(jana, id, { move: 'take' }, AT),
      tasks.move(marie, id, { move: 'take' }, AT),
      tasks.move(jana, id, { move: 'take' }, AT),
    ])
    assert.deepEqual(
      both.map((result) => result.ok && result.wasMade),
      [true, true, false],
    )
    let task = await read(id)
    assert.deepEqual(solverIds(task), [jana, marie])
    assert.equal(task.version, 3)
  })

  it('puts a started task back once its last solver lets it go', async () => {
    let id = await add('Doména', true)
    await moveAll(id, [
      [jana, 'take'],
      [marie, 'take'],
      [jana, 'start'],
    ])
    let first = await move(jana, id, 'let-go')
    assert.equal(first.ok && first.isBack, false)
    assert.equal((await read(id)).state, 'started')

    let last = await move(marie, id, 'let-go', hours(5))
    assert.equal(last.ok && last.isBack, true)
    let task = await read(id)
    assert.equal(task.state, 'ready')
    assert.equal(task.stateSince.toString(), hours(5).toString())
    assert.deepEqual(kinds(task).slice(-2), ['let_go', 'let_go'])
    assert.equal((await move(marie, id, 'let-go')).ok, true)
    assert.equal((await read(id)).version, task.version)
  })

  it('starts, stops and finishes for a solver alone, and keeps the result', async () => {
    let id = await add('Doména', true)
    assert.deepEqual(await move(jana, id, 'start'), CHANGED)
    await moveAll(id, [
      [jana, 'take'],
      [jana, 'start'],
    ])
    assert.deepEqual(await move(marie, id, 'stop'), CHANGED)
    assert.deepEqual(await move(marie, id, 'finish'), CHANGED)

    assert.equal((await move(jana, id, 'stop', hours(3))).ok, true)
    let stopped = await read(id)
    assert.equal(stopped.state, 'ready')
    assert.equal(stopped.stateSince.toString(), hours(3).toString())
    assert.deepEqual(solverIds(stopped), [jana])

    await moveAll(id, [
      [jana, 'start'],
      [jana, { move: 'finish', result: 'Zaplaceno na rok.' }],
    ])
    assert.equal((await read(id)).result, 'Zaplaceno na rok.')

    /* Reopened, it is not started, keeps its solvers and the result only in its history. */
    assert.equal((await move(marie, id, 'reopen', hours(6))).ok, true)
    let reopened = await read(id)
    assert.equal(reopened.state, 'ready')
    assert.equal(reopened.result, null)
    assert.equal(reopened.stateSince.toString(), hours(6).toString())
    assert.deepEqual(solverIds(reopened), [jana])
    let finish = reopened.history.find(({ kind }) => kind === 'done')
    assert.deepEqual(finish?.detail, { result: 'Zaplaceno na rok.' })
  })

  it('goes to the end of K řešení and back to the top of the backlog, without solvers', async () => {
    let id = await add('Doména')
    await add('Druhý')
    await add('Třetí', true)
    await moveAll(id, [[jana, 'ready']])
    assert.deepEqual(await titles('ready'), ['Třetí', 'Doména'])
    await moveAll(id, [
      [jana, 'take'],
      [marie, 'backlog'],
    ])
    assert.deepEqual(await titles('backlog'), ['Doména', 'Druhý'])
    let task = await read(id)
    assert.deepEqual(task.solvers, [])
    assert.deepEqual(task.history[0]!.lostBy, ['Jana Nováková'])
    assert.deepEqual(await move(marie, id, 'let-go'), CHANGED)
  })

  it('puts a card where it was dropped, from every column that leads to an ordered one', async () => {
    let [first, second] = [await add('První', true), await add('Druhý', true)]
    let id = await add('Doména')
    let drop = (step: 'backlog' | 'ready' | 'reopen' | 'stop', seen: string[], to: number) =>
      move(jana, id, { move: step, place: { seen, to } })

    assert.equal((await drop('ready', [first, second], 0)).ok, true)
    assert.deepEqual(await titles('ready'), ['Doména', 'První', 'Druhý'])
    await moveAll(id, [
      [jana, 'take'],
      [jana, 'start'],
    ])
    assert.equal((await drop('stop', [first, second], 1)).ok, true)
    assert.deepEqual(await titles('ready'), ['První', 'Doména', 'Druhý'])
    assert.deepEqual(solverIds(await read(id)), [jana])

    assert.equal((await drop('backlog', [], 0)).ok, true)
    assert.deepEqual(await titles('backlog'), ['Doména'])
    assert.deepEqual(await titles('ready'), ['První', 'Druhý'])
    let third = await add('Třetí')
    assert.equal(
      (await move(jana, first, { move: 'backlog', place: { seen: [third, id], to: 9 } })).ok,
      false,
    )
    let shown = (await tasks.listOnBoard(board, AT)).filter(({ state }) => state === 'backlog')
    let seen = shown.map((task) => task.id)
    assert.equal((await move(jana, first, { move: 'backlog', place: { seen, to: 1 } })).ok, true)
    assert.equal((await titles('backlog')).indexOf('První'), 1)
  })

  it('refuses a drop into an order that changed, and writes nothing', async () => {
    let [first, second] = [await add('První'), await add('Druhý')]
    let id = await add('Doména', true)
    await moveAll(id, [[jana, 'take']])
    let before = await read(id)
    for (let seen of [[second, first], [first], [], [first, second, id]]) {
      let place = { seen, to: 0 }
      assert.deepEqual(await move(marie, id, { move: 'backlog', place }), CHANGED, seen.join())
    }
    assert.deepEqual(await read(id), before)
    assert.deepEqual(await titles('backlog'), ['První', 'Druhý'])
  })

  it('is no refusal for the same drop sent twice', async () => {
    let [first, id] = [await add('První', true), await add('Doména')]
    let { version } = await read(id)
    let drop = { move: 'ready', place: { seen: [first], to: 0 }, version } as const
    assert.equal((await move(jana, id, drop)).ok, true)
    let again = await move(jana, id, drop)
    assert.deepEqual([again.ok, again.ok && again.wasMade], [true, false])
    assert.deepEqual(await titles('ready'), ['Doména', 'První'])
  })

  it('is cancelled from any open state and restored to the top of the backlog', async () => {
    await add('První')
    let id = await add('Doména', true)
    await moveAll(id, [
      [jana, 'take'],
      [jana, 'start'],
      [marie, { move: 'cancel', reason: 'Končíme s ní.' }],
    ])
    let cancelled = await read(id)
    assert.equal(cancelled.state, 'cancelled')
    assert.equal(cancelled.cancelReason, 'Končíme s ní.')
    assert.deepEqual(cancelled.solvers, [])
    assert.deepEqual(cancelled.history[0]!.lostBy, ['Jana Nováková'])
    for (let step of ['take', 'let-go', 'start', 'cancel', 'reopen'] as const) {
      assert.deepEqual(await move(jana, id, step), CHANGED, step)
    }

    await moveAll(id, [[jana, 'restore']])
    let restored = await read(id)
    assert.equal(restored.state, 'backlog')
    assert.equal(restored.cancelReason, null)
    assert.deepEqual(await titles('backlog'), ['Doména', 'První'])
    let cancelling = restored.history.find(({ kind }) => kind === 'cancelled')
    assert.deepEqual(cancelling?.detail, { reason: 'Končíme s ní.', solverIds: [jana] })
  })

  it('takes several solvers off at once, and nobody who does not have the task', async () => {
    let id = await add('Doména', true)
    await moveAll(id, [
      [jana, 'take'],
      [jana, 'start'],
    ])
    let both = { move: 'remove-solvers', solverIds: [jana, marie] } as const
    assert.deepEqual(await move(marie, id, both), CHANGED)
    await moveAll(id, [[marie, 'take']])

    assert.deepEqual(await move(marie, id, { move: 'remove-solvers', solverIds: [] }), CHANGED)
    let removed = await move(marie, id, both)
    assert.equal(removed.ok && removed.isBack, true)
    let task = await read(id)
    assert.equal(task.state, 'ready')
    assert.deepEqual(task.solvers, [])
    assert.deepEqual(task.history[0]!.lostBy, ['Jana Nováková', 'Marie Horáková'])
  })

  it('is refused on a version somebody changed first, and writes nothing', async () => {
    let id = await add('Doména', true)
    let { version } = await read(id)
    await moveAll(id, [[jana, 'take']])
    assert.deepEqual(await move(marie, id, { move: 'cancel', version }), CHANGED)
    assert.deepEqual(kinds(await read(id)), ['created', 'taken'])
  })

  it('is no refusal for the same form sent twice, unless it says something else', async () => {
    let id = await add('Doména', true)
    await moveAll(id, [
      [jana, 'take'],
      [jana, 'start'],
    ])
    let { version } = await read(id)
    let finish = { move: 'finish', result: 'Zaplaceno.', version } as const
    await moveAll(id, [[jana, finish]])
    let again = await move(jana, id, finish)
    assert.deepEqual([again.ok, again.ok && again.wasMade], [true, false])
    assert.deepEqual(await move(jana, id, { ...finish, result: 'Jinak.' }), CHANGED)
    assert.deepEqual(await move(marie, id, finish), CHANGED)
    assert.equal(kinds(await read(id)).filter((kind) => kind === 'done').length, 1)
  })

  it('says of a removal sent twice that the task went back only where it did', async () => {
    for (let isStarted of [false, true]) {
      let id = await add('Doména', true)
      await moveAll(id, [[jana, 'take']])
      if (isStarted) await moveAll(id, [[jana, 'start']])
      let { version } = await read(id)
      let removal = { move: 'remove-solvers', solverIds: [jana], version } as const
      for (let wasMade of [true, false]) {
        let result = await move(marie, id, removal)
        assert.equal(result.ok && result.wasMade, wasMade)
        assert.equal(result.ok && result.isBack, isStarted)
      }
    }
  })

  it('is refused on a closed board and of a task that is gone', async () => {
    let id = await add('Doména', true)
    await boards.close('marie.horakova@vednemesicnik.test', 'spolek', AT)
    assert.deepEqual(await move(jana, id, 'take'), { ok: false, reason: 'closed' })
    let gone = await tasks.move(jana, 'nobody', { move: 'take' }, AT)
    assert.deepEqual(gone, { ok: false, reason: 'missing' })
  })

  it('leaves the task as it was when its event cannot be written', async () => {
    let id = await add('Doména', true)
    await opened.database.exec(sql`CREATE TRIGGER refuse BEFORE INSERT ON task_events
      BEGIN SELECT raise(ABORT, 'refused'); END`)
    await assert.rejects(move(jana, id, 'take'))
    let task = await read(id)
    assert.deepEqual(task.solvers, [])
    assert.equal(task.version, 1)
  })
})
