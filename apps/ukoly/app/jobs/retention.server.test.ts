import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createBoardStore } from '../data/boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createPeopleStore, type PeopleStore } from '../data/people.server.ts'
import { sessions } from '../data/schema.generated.ts'
import { createTaskStore } from '../data/tasks.server.ts'
import { stamp } from '../domain/time.ts'
import { deleteExpired } from './retention.server.ts'

/* 3:00 on 14 December 2029 in Prague. */
const NIGHT = Temporal.Instant.from('2029-12-14T02:00:00Z')
const OVER_THREE_YEARS_AGO = Temporal.Instant.from('2026-12-13T02:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'
const TITLE = 'nazev-ke-smazani'

describe('the nightly retention', () => {
  let directory: string
  let opened: OpenDatabase
  let people: PeopleStore

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'ukoly-retention-'))
    opened = openDatabase(join(directory, 'ukoly.sqlite'))
    let { database } = opened
    await migrateDatabase(database)
    await createAdministratorStore(database).seedFirst(MARIE, OVER_THREE_YEARS_AGO)
    people = createPeopleStore(database)
    await people.recordSignIn(MARIE, 'Marie Horáková', OVER_THREE_YEARS_AGO)
    await people.recordSignIn(JANA, 'Jana Nováková', OVER_THREE_YEARS_AGO)
  })

  afterEach(async () => {
    await opened.close()
    await rm(directory, { force: true, recursive: true })
  })

  async function addSession(id: string, email: string, expiresAt: Temporal.Instant) {
    await opened.database.create(sessions, {
      created_at: stamp(OVER_THREE_YEARS_AGO),
      data: '{}',
      email,
      expires_at: stamp(expiresAt),
      id,
      last_seen_at: stamp(OVER_THREE_YEARS_AGO),
    })
  }

  /** A task of Jana's on Marie's board, cancelled over three years ago. */
  async function addExpiredTask(): Promise<void> {
    let { database } = opened
    let [marie, jana] = [(await people.find(MARIE))!.id, (await people.find(JANA))!.id]
    let boards = createBoardStore(database)
    await boards.add(
      { email: MARIE, id: marie },
      { groupEmail: 'vsichni@vednemesicnik.test', key: 'spolek', name: 'Spolek' },
      OVER_THREE_YEARS_AGO,
    )
    let board = (await boards.findByKey('spolek'))!.id
    let tasks = createTaskStore(database)
    let draft = { description: null, dueOn: null, links: [], title: TITLE }
    await tasks.add(
      jana,
      board,
      { ...draft, formKey: newKey(), isReady: false },
      OVER_THREE_YEARS_AGO,
    )
    let { id, version } = (await tasks.find(board, 1))!
    let cancel = { move: 'cancel', reason: null, version } as const
    assert.equal((await tasks.move(jana, id, cancel, OVER_THREE_YEARS_AGO)).ok, true)
  }

  async function sessionIds(): Promise<string[]> {
    return (await opened.database.findMany(sessions)).map(({ id }) => id)
  }

  async function isInFiles(text: string): Promise<boolean> {
    let files = await readdir(directory)
    let contents = await Promise.all(files.map((file) => readFile(join(directory, file))))
    return contents.some((bytes) => bytes.includes(text))
  }

  it('deletes the sessions that expired and keeps the rest', async () => {
    await addSession('gone', MARIE, NIGHT)
    await addSession('kept', MARIE, NIGHT.add({ seconds: 1 }))
    await deleteExpired(opened.database, NIGHT)
    assert.deepEqual(await sessionIds(), ['kept'])
  })

  it('forgets in the same night whom only an old task and an expired session named', async () => {
    await addExpiredTask()
    await addSession('expired', JANA, NIGHT.subtract({ hours: 1 }))
    await deleteExpired(opened.database, NIGHT)
    assert.equal(await people.find(JANA), null)
    assert.notEqual(await people.find(MARIE), null)
  })

  it('keeps somebody who is signed in, though nothing else names them', async () => {
    await addSession('signed-in', JANA, NIGHT.add({ hours: 1 }))
    await deleteExpired(opened.database, NIGHT)
    assert.notEqual(await people.find(JANA), null)
  })

  it('leaves somebody whose sign-in is still being finished', async () => {
    let arrivals = { 'eva.mala': 59, 'tomas.dvorak': 61 }
    for (let [name, minutes] of Object.entries(arrivals)) {
      let email = `${name}@vednemesicnik.test`
      await people.recordSignIn(email, name, NIGHT.subtract({ minutes }))
    }
    await deleteExpired(opened.database, NIGHT)
    assert.notEqual(await people.find('eva.mala@vednemesicnik.test'), null)
    assert.equal(await people.find('tomas.dvorak@vednemesicnik.test'), null)
  })

  it('leaves nothing of a deleted task and a forgotten person in the files', async () => {
    await addExpiredTask()
    for (let text of [TITLE, JANA]) assert.equal(await isInFiles(text), true, text)
    await deleteExpired(opened.database, NIGHT)
    for (let text of [TITLE, JANA]) assert.equal(await isInFiles(text), false, text)
    assert.equal(await isInFiles(MARIE), true)
  })

  it('fails while the files are in use, and erases what was left the next night', async (testContext) => {
    testContext.mock.method(console, 'warn', () => {})
    await addExpiredTask()
    let reader = new DatabaseSync(join(directory, 'ukoly.sqlite'))
    try {
      reader.exec('BEGIN')
      reader.prepare('SELECT * FROM tasks').all()
      await opened.database.exec('PRAGMA busy_timeout = 1')
      await assert.rejects(
        deleteExpired(opened.database, NIGHT),
        /Deleted rows may still be in the database file/,
      )
      assert.equal(await isInFiles(TITLE), true)

      reader.exec('COMMIT')
      await deleteExpired(opened.database, NIGHT.add({ hours: 24 }))
      assert.equal(await isInFiles(TITLE), false)
    } finally {
      reader.close()
    }
  })
})
