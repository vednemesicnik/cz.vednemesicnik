import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { stamp } from '../domain/time.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore, type PeopleStore } from './people.server.ts'
import {
  administrators,
  boards,
  deletedTasks,
  people as peopleTable,
  sessions,
  settingsChanges,
  solvers,
  taskEvents,
  tasks,
} from './schema.generated.ts'

const AT = Temporal.Instant.from('2026-12-14T02:00:00Z')
const LONG_AGO = AT.subtract({ hours: 24 * 400 })
/** Named by nothing but what a test says. */
const JANA = 'jana.novakova@vednemesicnik.test'
/** The author of the board and the task the others are named on. */
const MARIE = 'marie.horakova@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'

let opened: OpenDatabase
let people: PeopleStore
let marie: string
let boardId: string
let taskId: string

function boardOf(author: string, key: string) {
  return {
    closed_at: null,
    created_at: stamp(LONG_AGO),
    created_by: author,
    group_email: `${key}@vednemesicnik.test`,
    id: newRowId(),
    key,
    name: key,
    next_number: 3,
  }
}

function taskOf(author: string, number: number) {
  return {
    board_id: boardId,
    cancel_reason: null,
    cancelled_at: null,
    created_at: stamp(LONG_AGO),
    created_by: author,
    description: null,
    done_at: null,
    done_note: null,
    due_on: null,
    form_hash: `form-${number}`,
    id: newRowId(),
    number,
    position: number,
    ready_at: null,
    started_at: null,
    title: 'Úkol',
    version: 1,
  }
}

function administratorOf(email: string, addedBy: string | null) {
  return { added_at: stamp(LONG_AGO), added_by: addedBy, email, id: newRowId() }
}

/** The column of each reference to a row of `people`, with a row that names somebody by it. */
const BY_ID: Record<string, (id: string) => Promise<unknown>> = {
  'boards.created_by': (id) => opened.database.create(boards, boardOf(id, 'web')),
  'deleted_tasks.deleted_by': (id) =>
    opened.database.create(deletedTasks, {
      board_id: boardId,
      deleted_at: stamp(LONG_AGO),
      deleted_by: id,
      id: newRowId(),
      number: 2,
      reason: 'Přidáno omylem.',
    }),
  'settings_changes.person_id': (id) =>
    opened.database.create(settingsChanges, {
      at: stamp(LONG_AGO),
      field: 'administrator',
      id: newRowId(),
      new_value: TOMAS,
      old_value: null,
      person_id: id,
    }),
  'solvers.person_id': (id) =>
    opened.database.create(solvers, {
      person_id: id,
      taken_at: stamp(LONG_AGO),
      task_id: taskId,
    }),
  'task_events.person_id': (id) =>
    opened.database.create(taskEvents, {
      at: stamp(LONG_AGO),
      detail: null,
      id: newRowId(),
      kind: 'let_go',
      person_id: id,
      task_id: taskId,
    }),
  'tasks.created_by': (id) => opened.database.create(tasks, taskOf(id, 2)),
}

/** The tables that name a person by their address. */
const BY_ADDRESS: Record<string, (email: string) => Promise<unknown>> = {
  'administrators.added_by': (email) =>
    opened.database.create(administrators, administratorOf(TOMAS, email)),
  'administrators.email': (email) =>
    opened.database.create(administrators, administratorOf(email, null)),
  'sessions.email': (email) =>
    opened.database.create(sessions, {
      created_at: stamp(LONG_AGO),
      data: '{}',
      email,
      expires_at: stamp(AT.add({ hours: 1 })),
      id: 'session',
      last_seen_at: stamp(LONG_AGO),
    }),
}

async function addresses(): Promise<string[]> {
  let rows = await opened.database.findMany(peopleTable, { orderBy: ['email', 'asc'] })
  return rows.map(({ email }) => email)
}

describe('the sweep of the people nothing names', () => {
  beforeEach(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    people = createPeopleStore(opened.database)
    await people.recordSignIn(MARIE, 'Marie Horáková', LONG_AGO)
    await people.recordSignIn(JANA, 'Jana Nováková', LONG_AGO)
    marie = (await people.find(MARIE))!.id
    let board = boardOf(marie, 'spolek')
    boardId = board.id
    await opened.database.create(boards, board)
    let task = taskOf(marie, 1)
    taskId = task.id
    await opened.database.create(tasks, task)
  })

  afterEach(() => opened.close())

  it('deletes somebody nothing names', async () => {
    await people.sweep(AT)
    assert.deepEqual(await addresses(), [MARIE])
  })

  for (let [column, name] of Object.entries(BY_ID)) {
    it(`keeps somebody named by ${column} alone`, async () => {
      await name((await people.find(JANA))!.id)
      await people.sweep(AT)
      assert.deepEqual(await addresses(), [JANA, MARIE])
    })
  }

  for (let [column, name] of Object.entries(BY_ADDRESS)) {
    it(`keeps somebody named by ${column} alone`, async () => {
      await name(JANA)
      await people.sweep(AT)
      assert.deepEqual(await addresses(), [JANA, MARIE])
    })
  }

  /* A reference the sweep does not know would fail every night's run for good. */
  it('knows every reference to a person in the schema', async () => {
    let result = await opened.database.exec(
      `SELECT tables.name || '.' || keys."from" AS reference
        FROM sqlite_schema AS tables JOIN pragma_foreign_key_list(tables.name) AS keys
        WHERE tables.type = 'table' AND keys."table" = 'people'
        ORDER BY reference`,
    )
    assert.deepEqual(
      (result.rows ?? []).map(({ reference }) => reference),
      Object.keys(BY_ID),
    )
  })

  it('leaves somebody whose first sign-in may still be under way', async () => {
    await people.recordSignIn(TOMAS, 'Tomáš Dvořák', AT)
    await people.sweep(AT)
    assert.deepEqual(await addresses(), [MARIE, TOMAS])
    await people.sweep(AT.add({ milliseconds: 1 }))
    assert.deepEqual(await addresses(), [MARIE])
  })
})
