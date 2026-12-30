import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  createSettingsChangeStore,
  type FieldChange,
} from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { boardGroupField, boardNameField } from '../domain/settings-fields.ts'
import { type BoardDraft, type BoardStore, createBoardStore } from './boards.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createPeopleStore } from './people.server.ts'

/* What each change of a board leaves in the changes of Settings. */

const ADDED = Temporal.Instant.from('2026-12-17T10:00:00Z')
const LATER = Temporal.Instant.from('2026-12-18T10:00:00Z')
const MARIE = 'marie.horakova@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'

const REDAKCE: BoardDraft = {
  groupEmail: 'redakce@vednemesicnik.test',
  key: 'redakce',
  name: 'Redakce',
}
const SPOLEK: BoardDraft = {
  groupEmail: 'vsichni@vednemesicnik.test',
  key: 'spolek',
  name: 'Spolek',
}

describe('the changes of a board', () => {
  let opened: OpenDatabase
  let boards: BoardStore
  let marie: { email: string; id: string }
  let redakce: string

  beforeEach(async () => {
    opened = openDatabase(':memory:')
    let { database } = opened
    await migrateDatabase(database)
    await createAdministratorStore(database).seedFirst(MARIE, ADDED)
    let people = createPeopleStore(database)
    await people.recordSignIn(MARIE, 'Marie Horáková', ADDED)
    await people.recordSignIn(JANA, 'Jana Nováková', ADDED)
    marie = { email: MARIE, id: (await people.find(MARIE))!.id }
    boards = createBoardStore(database)
    assert.deepEqual(await boards.add(marie, REDAKCE, ADDED), { ok: true })
    redakce = (await boards.findByKey('redakce'))!.id
  })

  afterEach(() => opened.close())

  /** What was recorded since the board was added, newest first, without who and when. */
  async function recorded(): Promise<FieldChange[]> {
    let changes = await createSettingsChangeStore(opened.database).all()
    return changes
      .slice(0, -2)
      .map(({ field, newValue, oldValue }) => ({ field, newValue, oldValue }))
  }

  it('hold the name and the group it was added with, who added it and when', async () => {
    let changes = await createSettingsChangeStore(opened.database).all()
    let added = { at: ADDED, by: { email: null, name: 'Marie Horáková' }, oldValue: null }
    assert.deepEqual(
      changes.map(({ id: _id, ...change }) => change),
      [
        { ...added, field: boardNameField(redakce), newValue: REDAKCE.name },
        { ...added, field: boardGroupField(redakce), newValue: REDAKCE.groupEmail },
      ],
    )
  })

  it('hold only what an edit changed', async () => {
    let groupEmail = 'sefredaktorstvo@vednemesicnik.test'
    await boards.edit(MARIE, 'redakce', { groupEmail, name: REDAKCE.name }, LATER)
    let group = {
      field: boardGroupField(redakce),
      newValue: groupEmail,
      oldValue: REDAKCE.groupEmail,
    }
    assert.deepEqual(await recorded(), [group])

    await boards.edit(MARIE, 'redakce', { groupEmail, name: 'Redakce a web' }, LATER)
    let name = { field: boardNameField(redakce), newValue: 'Redakce a web', oldValue: 'Redakce' }
    assert.deepEqual(await recorded(), [name, group])
  })

  it('hold its closing by its name', async () => {
    await boards.close(MARIE, 'redakce', LATER)
    assert.deepEqual(await recorded(), [
      { field: boardNameField(redakce), newValue: null, oldValue: 'Redakce' },
    ])
  })

  it('hold nothing of an edit that changes nothing, nor of a refused one', async () => {
    await boards.edit(MARIE, 'redakce', REDAKCE, LATER)
    assert.deepEqual(await recorded(), [])

    await boards.add(marie, SPOLEK, LATER)
    let before = await recorded()
    let refusals = [
      await boards.add(marie, SPOLEK, LATER),
      await boards.edit(MARIE, 'redakce', { ...REDAKCE, name: SPOLEK.name }, LATER),
      await boards.edit(MARIE, 'nic', REDAKCE, LATER),
      await boards.edit(JANA, 'redakce', { ...REDAKCE, name: 'Web' }, LATER),
      await boards.close(JANA, 'redakce', LATER),
    ]
    assert.deepEqual(
      refusals.map(({ ok }) => ok),
      [false, false, false, false, false],
    )
    assert.deepEqual(await recorded(), before)
  })

  it('hold the change back when they cannot be written', async () => {
    await opened.database.exec('DROP TABLE settings_changes')

    await assert.rejects(boards.add(marie, SPOLEK, LATER))
    await assert.rejects(boards.edit(MARIE, 'redakce', { ...REDAKCE, name: 'Web' }, LATER))
    await assert.rejects(boards.close(MARIE, 'redakce', LATER))

    let [board, ...others] = await boards.list()
    assert.deepEqual(others, [])
    assert.equal(board?.name, 'Redakce')
    assert.equal(board?.closedAt, null)
  })
})
