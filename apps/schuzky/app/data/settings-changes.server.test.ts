import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { sweepSessions } from '../jobs/session-sweep.server.ts'
import {
  type AssociationCalendarStore,
  createAssociationCalendarStore,
} from './association-calendar.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createInvitableGroupStore } from './invitable-groups.server.ts'
import { createOrganiserGroupStore } from './organiser-groups.server.ts'

/* What of Settings is recorded, and what is not. */

const AT = Temporal.Instant.from('2026-12-09T08:00:00Z')
const LATER = AT.add({ hours: 1 })
const MARIE = 'marie.horakova@vednemesicnik.test'
const EVA = 'eva.mala@vednemesicnik.test'
const BOARD = 'vybor@vednemesicnik.test'
const MEETINGS = { hasMeet: true, id: 'spolek', name: 'Schůzky' }

let opened: OpenDatabase | undefined
let calendar: AssociationCalendarStore

/** The changes there are, newest first. */
async function recorded() {
  let changes = await createSettingsChangeStore(opened!.database).all()
  return changes.map(({ field, newValue, oldValue }) => ({ field, newValue, oldValue }))
}

function kept({ id, name }: { id: string; name: string }): string {
  return JSON.stringify({ id, name })
}

describe('the record of the changes of Settings', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    calendar = createAssociationCalendarStore(opened.database)
    await createAdministratorStore(opened.database).seedFirst(MARIE, AT)
    await createPeopleStore(opened.database).recordSignIn(MARIE, 'Marie Horáková', AT)
  })

  after(async () => {
    await opened?.close()
  })

  it('tells the two lists of groups apart', async () => {
    let invitable = createInvitableGroupStore(opened!.database)
    await createOrganiserGroupStore(opened!.database).add(MARIE, BOARD, null, AT)
    await invitable.add(MARIE, BOARD, 'Výbor spolku', AT)
    let [group] = await invitable.list()
    await invitable.remove(MARIE, group!.id)

    assert.deepEqual(await recorded(), [
      { field: 'invitable-group', newValue: null, oldValue: BOARD },
      { field: 'invitable-group', newValue: BOARD, oldValue: null },
      { field: 'organiser-group', newValue: BOARD, oldValue: null },
    ])
  })

  it('holds the calendar with its ID, so one of the same name is another', async () => {
    let namesake = { ...MEETINGS, id: 'jiny' }
    await calendar.save(MARIE, MEETINGS, AT)
    await calendar.save(MARIE, namesake, LATER)

    assert.deepEqual(await recorded(), [
      { field: 'calendar', newValue: kept(namesake), oldValue: kept(MEETINGS) },
      { field: 'calendar', newValue: kept(MEETINGS), oldValue: null },
    ])
  })

  it('leaves out the calendar picked again and one renamed in Google', async () => {
    await calendar.save(MARIE, MEETINGS, AT)
    await calendar.save(MARIE, MEETINGS, LATER)
    await calendar.record({ ...MEETINGS, name: 'Schůzky spolku' })
    await calendar.save(MARIE, { ...MEETINGS, hasMeet: false, name: 'Schůzky 2027' }, LATER)

    assert.equal((await recorded()).length, 1)
    assert.equal((await calendar.find())?.name, 'Schůzky 2027')
  })

  it('leaves out a calendar refused to somebody who does not administer', async () => {
    await createPeopleStore(opened!.database).recordSignIn(EVA, 'Eva Malá', AT)
    assert.deepEqual(await calendar.save(EVA, MEETINGS, AT), { ok: false, reason: 'not-admin' })
    assert.deepEqual(await recorded(), [])
  })

  it('changes no calendar it cannot record', async () => {
    await opened!.database.exec('DROP TABLE settings_changes')
    await assert.rejects(calendar.save(MARIE, MEETINGS, AT))
    assert.equal(await calendar.find(), null)
  })

  it('keeps whoever it names after their session and their role are gone', async () => {
    let { database } = opened!
    let administrators = createAdministratorStore(database)
    await calendar.save(MARIE, MEETINGS, AT)
    await administrators.add(MARIE, EVA, AT)
    let marie = (await administrators.list()).find(({ email }) => email === MARIE)
    await administrators.remove(EVA, marie!.id)
    let eva = (await administrators.list())[0]!
    await database.exec(`DELETE FROM administrators WHERE id = '${eva.id}'`)

    await sweepSessions(database, AT.add({ hours: 24 * 400 }))

    let [change] = await createSettingsChangeStore(database).all()
    assert.equal(change?.by.name, 'Marie Horáková')
  })
})
