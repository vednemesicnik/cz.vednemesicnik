import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { type OpenDatabase } from '../database.server.ts'
import { addPerson, settingsChangesDatabase } from '../fixtures/settings-changes-database.ts'
import {
  createSettingsChangeStore,
  recordSettingsChanges,
  recordSettingsChangesOf,
} from './settings-changes.server.ts'

const MORNING = Temporal.Instant.from('2026-12-30T08:00:00Z')
const EVENING = Temporal.Instant.from('2026-12-30T18:00:00Z')

async function withChanges(run: (opened: OpenDatabase) => Promise<void>): Promise<void> {
  let opened = await settingsChangesDatabase()
  try {
    await addPerson(opened, 'marie', 'marie.horakova@vednemesicnik.test', 'Marie Horáková')
    await addPerson(opened, 'jan', 'jan.novak@vednemesicnik.test', null)
    await run(opened)
  } finally {
    await opened.close()
  }
}

describe('the changes of Settings', () => {
  it('are read newest first, those of one save in the order Settings has', async () => {
    await withChanges(async ({ database }) => {
      let changes = createSettingsChangeStore(database)
      assert.deepEqual(await changes.all(), [])
      assert.equal(await changes.latest(), null)

      await recordSettingsChanges(database, {
        at: MORNING,
        changes: [
          { field: 'name', newValue: 'Spolek', oldValue: null },
          { field: 'account', newValue: 'první', oldValue: null },
        ],
        personId: 'marie',
      })
      await recordSettingsChanges(database, {
        at: EVENING,
        changes: [{ field: 'account', newValue: 'druhý', oldValue: 'první' }],
        personId: 'jan',
      })

      let marie = { email: null, name: 'Marie Horáková' }
      let newest = {
        at: EVENING,
        by: { email: 'jan.novak@vednemesicnik.test', name: null },
        field: 'account',
        newValue: 'druhý',
        oldValue: 'první',
      }
      assert.deepEqual(
        (await changes.all()).map(({ id: _id, ...change }) => change),
        [
          newest,
          { at: MORNING, by: marie, field: 'name', newValue: 'Spolek', oldValue: null },
          { at: MORNING, by: marie, field: 'account', newValue: 'první', oldValue: null },
        ],
      )
      let { id: _id, ...latest } = (await changes.latest())!
      assert.deepEqual(latest, newest)
    })
  })

  it('leave out a field that stays as it stood', async () => {
    await withChanges(async ({ database }) => {
      await recordSettingsChanges(database, {
        at: MORNING,
        changes: [
          { field: 'name', newValue: 'Spolek', oldValue: 'Spolek' },
          { field: 'web', newValue: null, oldValue: null },
        ],
        personId: 'marie',
      })
      assert.deepEqual(await createSettingsChangeStore(database).all(), [])
    })
  })

  it('are recorded under whoever signed in with the address, and under nobody else', async () => {
    await withChanges(async ({ database }) => {
      let changes = createSettingsChangeStore(database)
      let change = { field: 'web', newValue: 'nový', oldValue: null }
      let of = (actor: string) =>
        recordSettingsChangesOf(database, { actor, at: MORNING, changes: [change] })

      await of('jan.novak@vednemesicnik.test')
      assert.equal((await changes.latest())?.by.email, 'jan.novak@vednemesicnik.test')
      await assert.rejects(of('nikdo@vednemesicnik.test'))
    })
  })

  it('go with a save that fails', async () => {
    await withChanges(async ({ database }) => {
      await assert.rejects(
        database.transaction(async (transaction) => {
          await recordSettingsChanges(transaction, {
            at: MORNING,
            changes: [{ field: 'web', newValue: 'nový', oldValue: null }],
            personId: 'marie',
          })
          throw new Error('The save failed.')
        }),
      )
      assert.deepEqual(await createSettingsChangeStore(database).all(), [])
    })
  })
})
