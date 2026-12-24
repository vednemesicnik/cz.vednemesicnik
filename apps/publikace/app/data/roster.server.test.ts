import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Database, sql } from 'remix/data-table'

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import type { CheckedPerson } from '../domain/public/roster-form.ts'
import { createTestApp } from '../test-app.server.ts'
import { migrateDatabase, openDatabase } from './database.server.ts'
import { createRosterRoleStore } from './roster-roles.server.ts'
import { createRosterStore, type RosterStore } from './roster.server.ts'
import {
  rosterEmails,
  rosterPeople,
  rosterPersonRoles,
  rosterRemovals,
} from './schema.generated.ts'

const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
const JAKUB = { email: 'jakub@vednemesicnik.test', name: 'Jakub Novák' }
const TODAY = Temporal.PlainDate.from('2026-12-21')

function at(minute: number): Temporal.Instant {
  return Temporal.Instant.from('2026-12-21T09:00:00Z').add({ minutes: minute })
}

/** The store over a fresh database with the two roles, whose IDs are handed in their order. */
async function withStore(
  run: (store: RosterStore, roleIds: string[], database: Database) => Promise<void>,
): Promise<void> {
  let app = await createTestApp()
  try {
    let store = createRosterStore(app.database)
    let roleStore = createRosterRoleStore(app.database)
    await roleStore.add({ name: 'Redaktorka/redaktor', webLabel: 'Redakce' })
    await roleStore.add({ name: 'Korektorka/korektor', webLabel: 'Korektura' })
    let roles = await store.listRoles()
    await run(
      store,
      roles.map(({ id }) => id),
      app.database,
    )
  } finally {
    await app.close()
  }
}

function person(rest: Partial<CheckedPerson> = {}): CheckedPerson {
  return {
    emails: ['alzbeta@external.test'],
    joinedOn: '2024-02-12',
    name: 'Alžběta Černá',
    roleIds: [],
    ...rest,
  }
}

async function added(store: RosterStore, input: CheckedPerson): Promise<string> {
  let outcome = await store.add({ at: at(1), by: MARIE, person: input })
  if (outcome.kind !== 'added') throw new Error('The person was not added.')
  return outcome.id
}

describe('the roster store', () => {
  it('adds a person to the newsroom with the addresses as typed and the roles as the web has them', () =>
    withStore(async (store, roleIds) => {
      let emails = ['z@external.test', 'a@external.test']
      let id = await added(store, person({ emails, roleIds: roleIds.toReversed() }))

      let found = await store.find(id)
      assert.deepEqual(found?.emails, emails)
      assert.deepEqual(
        found?.roles.map(({ webLabel }) => webLabel),
        ['Redakce', 'Korektura'],
      )
      assert.equal(found?.isInNewsroom, true)
      assert.deepEqual(found?.joinedOn, Temporal.PlainDate.from('2024-02-12'))
      assert.deepEqual(found?.changedBy, MARIE)
      assert.deepEqual(found?.cameOn, TODAY)
    }))

  it('gives an address somebody has to nobody else, in the newsroom or outside it', () =>
    withStore(async (store) => {
      let alzbeta = await added(store, person())
      let state = { at: at(2), by: MARIE, id: alzbeta, today: TODAY }
      let id = await added(store, person({ emails: ['jan@external.test'], name: 'Jan Černý' }))
      let emails = ['jina@external.test', 'alzbeta@external.test']
      for (let isInNewsroom of [true, false]) {
        await store.setState({ ...state, isInNewsroom })
        let conflict = {
          kind: 'email-taken',
          taken: [{ email: 'alzbeta@external.test', isInNewsroom, name: 'Alžběta Černá' }],
        }
        for (let name of ['Alžběta Černá', 'Jan Černý']) {
          let changed = person({ emails, name })
          assert.deepEqual(await store.add({ at: at(3), by: MARIE, person: changed }), conflict)
          let edit = { at: at(3), by: MARIE, id, person: changed, shownAt: at(1) }
          assert.deepEqual(await store.edit(edit), conflict)
        }
      }
      assert.deepEqual((await store.find(id))?.emails, ['jan@external.test'])
      assert.equal((await store.listPeople()).length, 2)
    }))

  it('adds one of two people of one address sent at once', () =>
    withStore(async (store) => {
      let send = (name: string) => store.add({ at: at(1), by: MARIE, person: person({ name }) })
      let outcomes = await Promise.all([send('Alžběta Černá'), send('Jan Černý')])
      assert.deepEqual(
        outcomes.map(({ kind }) => kind),
        ['added', 'email-taken'],
      )
      assert.equal((await store.listPeople()).length, 1)
    }))

  it('saves a person under the addresses they have, and gives a freed one to somebody else', () =>
    withStore(async (store) => {
      let emails = ['alzbeta@external.test', 'cerna@external.test']
      let id = await added(store, person({ emails }))
      let edit = (kept: string[], minute: number) =>
        store.edit({
          at: at(minute),
          by: JAKUB,
          id,
          person: person({ emails: kept }),
          shownAt: at(minute - 1),
        })
      assert.equal((await edit(emails.toReversed(), 2)).kind, 'saved')
      assert.deepEqual((await store.find(id))?.changedBy, JAKUB)
      assert.equal((await edit(['alzbeta@external.test'], 3)).kind, 'saved')
      await added(store, person({ emails: ['cerna@external.test'], name: 'Jan Černý' }))
    }))

  it('saves nothing over a change made since the form was drawn', () =>
    withStore(async (store) => {
      let id = await added(store, person())
      await store.setState({ at: at(2), by: JAKUB, id, isInNewsroom: false, today: TODAY })
      let changed = person({ name: 'Alžběta Bílá' })
      let edited = await store.edit({ at: at(3), by: MARIE, id, person: changed, shownAt: at(1) })
      assert.deepEqual(edited, { kind: 'changed-meanwhile' })
      assert.equal((await store.find(id))?.name, 'Alžběta Černá')
    }))

  it('leaves the person as they were when an edit fails midway', () =>
    withStore(async (store, roleIds, database) => {
      let id = await added(store, person({ roleIds }))
      let before = await store.find(id)
      await database.exec(sql`
        CREATE TRIGGER refuse_eva BEFORE INSERT ON roster_emails
        WHEN NEW.email = 'eva@external.test'
        BEGIN SELECT RAISE(ABORT, 'refused'); END
      `)
      let changed = person({ emails: ['eva@external.test'], name: 'Eva Černá' })
      await assert.rejects(() =>
        store.edit({ at: at(2), by: JAKUB, id, person: changed, shownAt: at(1) }),
      )
      assert.deepEqual(await store.find(id), before)
    }))

  it('writes nobody under a role removed meanwhile', () =>
    withStore(async (store) => {
      let id = await added(store, person())
      let changed = person({ name: 'Alžběta Bílá', roleIds: [newRowId()] })
      let somebody = { ...changed, emails: ['bila@external.test'] }
      assert.deepEqual(await store.add({ at: at(2), by: MARIE, person: somebody }), {
        kind: 'role-gone',
      })
      let edited = await store.edit({ at: at(2), by: MARIE, id, person: changed, shownAt: at(1) })
      assert.deepEqual(edited, { kind: 'role-gone' })
      assert.deepEqual(
        (await store.listPeople()).map(({ name }) => name),
        ['Alžběta Černá'],
      )
    }))
})

describe('the state on the roster', () => {
  it('keeps the day a person left on, until they come back', () =>
    withStore(async (store, roleIds) => {
      let id = await added(store, person({ roleIds }))
      let left = await store.setState({
        at: at(2),
        by: JAKUB,
        id,
        isInNewsroom: false,
        today: TODAY,
      })
      assert.deepEqual(left, {
        formerLeftOn: null,
        hasRoles: true,
        kind: 'changed',
        name: 'Alžběta Černá',
      })
      assert.deepEqual((await store.find(id))?.leftOn, TODAY)

      let again = { at: at(3), by: MARIE, id, isInNewsroom: false, today: TODAY.add({ days: 1 }) }
      assert.deepEqual(await store.setState(again), {
        hasRoles: true,
        kind: 'already',
        name: 'Alžběta Černá',
      })
      assert.deepEqual((await store.find(id))?.leftOn, TODAY)

      let back = await store.setState({ ...again, at: at(4), isInNewsroom: true })
      assert.deepEqual(back, {
        formerLeftOn: TODAY,
        hasRoles: true,
        kind: 'changed',
        name: 'Alžběta Černá',
      })
      let found = await store.find(id)
      assert.equal(found?.leftOn, null)
      assert.deepEqual(found?.joinedOn, Temporal.PlainDate.from('2024-02-12'))
    }))

  it('says when the person last came: on a return, not on a leaving', () =>
    withStore(async (store) => {
      let id = await added(store, person())
      let later = TODAY.add({ days: 9 })
      await store.setState({ at: at(2), by: MARIE, id, isInNewsroom: false, today: later })
      assert.deepEqual((await store.find(id))?.cameOn, TODAY)
      await store.setState({ at: at(3), by: MARIE, id, isInNewsroom: true, today: later })
      assert.deepEqual((await store.find(id))?.cameOn, later)
    }))

  it('is restored with its day, only while nothing changed since', () =>
    withStore(async (store) => {
      let id = await added(store, person())
      let change = { at: at(2), by: MARIE, id, today: TODAY }
      await store.setState({ ...change, isInNewsroom: false })
      await store.setState({ ...change, at: at(3), isInNewsroom: true })
      let undo = { by: MARIE, id, isInNewsroom: false, leftOn: TODAY, undone: at(3) }

      assert.equal(await store.restoreState({ ...undo, at: at(4) }), 'restored')
      assert.deepEqual((await store.find(id))?.leftOn, TODAY)
      assert.equal(await store.restoreState({ ...undo, at: at(5) }), 'changed-meanwhile')
    }))
})

describe('an erased person', () => {
  it('leaves nothing but the ID', () =>
    withStore(async (store, roleIds, database) => {
      let id = await added(store, person({ roleIds }))
      assert.equal(await store.remove(id, at(2)), true)
      assert.equal(await store.remove(id, at(3)), false)
      assert.equal(await store.find(id), null)
      assert.equal(await database.count(rosterEmails), 0)
      assert.equal(await database.count(rosterPersonRoles), 0)
      assert.deepEqual(await database.findMany(rosterRemovals), [
        { id, removed_at: '2026-12-21T09:02:00.000Z' },
      ])

      let state = { at: at(4), by: MARIE, id, isInNewsroom: false, today: TODAY }
      assert.deepEqual(await store.setState(state), { kind: 'gone' })
    }))

  it('is no longer named as the one who changed others', () =>
    withStore(async (store) => {
      let editor = await added(store, person({ emails: ['jiny@external.test', JAKUB.email] }))
      let byEditor = await store.add({
        at: at(2),
        by: JAKUB,
        person: person({ emails: ['eva@external.test'], name: 'Eva Adamová' }),
      })
      let byOther = await added(store, person({ emails: [], name: 'Jan Říha' }))
      if (byEditor.kind !== 'added') throw new Error('The person was not added.')

      await store.remove(editor, at(3))
      assert.equal((await store.find(byEditor.id))?.changedBy, null)
      assert.deepEqual((await store.find(byOther))?.changedBy, MARIE)
    }))

  it('is recognised by the name when they signed in with an address the roster has not', () =>
    withStore(async (store) => {
      let changed = await added(store, person())
      let editor = await added(
        store,
        person({ emails: ['m@external.test'], name: 'Marie Horáková' }),
      )
      await store.remove(editor, at(3))
      assert.equal((await store.find(changed))?.changedBy, null)
    }))

  it('is recognised past an invisible character in the name the roster has', () =>
    withStore(async (store, _roleIds, database) => {
      let changed = await added(store, person())
      let editor = await added(store, person({ emails: ['m@external.test'], name: MARIE.name }))
      await database.update(rosterPeople, editor, { name: 'Marie Ho\u200bráková' })
      await store.remove(editor, at(3))
      assert.equal((await store.find(changed))?.changedBy, null)
    }))

  it('is gone from the database file', async () => {
    let directory = await mkdtemp(join(tmpdir(), 'publikace-roster-'))
    let path = join(directory, 'publikace.sqlite')
    let { close, database } = openDatabase(path)
    try {
      await migrateDatabase(database)
      let store = createRosterStore(database)
      let id = await added(store, person({ emails: ['smazana@external.test'] }))
      await store.remove(id, at(2))
      for (let file of await readdir(directory)) {
        let bytes = await readFile(join(directory, file))
        assert.equal(bytes.includes('smazana@external.test'), false, file)
      }
    } finally {
      await close()
      await rm(directory, { recursive: true })
    }
  })
})
