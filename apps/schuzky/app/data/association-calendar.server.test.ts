import { migrateDatabase, openDatabase } from './database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createAssociationCalendarStore } from './association-calendar.server.ts'
import { associationCalendar, calendarEvents, meetings } from './schema.generated.ts'

const PICKED = { hasMeet: true, id: 'spolek', name: 'Schůzky' }
const AT = '2026-12-01T12:00:00.000Z'

describe('createAssociationCalendarStore', () => {
  let opened: ReturnType<typeof openDatabase>
  let store: ReturnType<typeof createAssociationCalendarStore>

  beforeEach(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    store = createAssociationCalendarStore(opened.database)
    await opened.database.create(associationCalendar, {
      calendar_id: PICKED.id,
      chosen_at: AT,
      has_meet: PICKED.hasMeet,
      id: 1,
      name: PICKED.name,
    })
  })

  afterEach(async () => {
    await opened.close()
  })

  it('keeps what Google says of the picked calendar, and nothing of another', async () => {
    await store.record({ hasMeet: false, id: 'spolek', name: 'Schůzky spolku' })
    assert.deepEqual(await store.find(), { hasMeet: false, id: 'spolek', name: 'Schůzky spolku' })
    await store.record({ ...PICKED, id: 'akce' })
    assert.equal((await store.find())?.name, 'Schůzky spolku')
  })

  it('learns that Meet is allowed again although the name stays', async () => {
    await store.recordWithoutMeet('spolek')
    await store.record(PICKED)
    assert.equal((await store.find())?.hasMeet, true)
  })

  it('renames the calendar of its events too, and of no other', async () => {
    await opened.database.create(meetings, {
      are_votes_visible: true,
      created_at: AT,
      deadline: '2026-12-07',
      description: '',
      duration_minutes: 60,
      has_meet: true,
      key: 'schuzka',
      organiser_email: 'jakub.novak@vednemesicnik.test',
      place: '',
      state: 'confirmed',
      submission_key: 'submission-abcdefgh',
      title: 'Schůze',
    })
    for (let id of ['spolek', 'akce']) {
      await opened.database.create(calendarEvents, {
        attempted_at: AT,
        calendar: 'association',
        calendar_id: id,
        calendar_name: 'Dříve',
        deleted_at: id === 'akce' ? AT : null,
        ends_at: '2026-12-10T19:00',
        event_id: `udalost-${id}`,
        has_meet: false,
        id: newRowId(),
        meeting_key: 'schuzka',
        request_id: id,
        starts_at: '2026-12-10T18:00',
        status: 'created',
      })
    }
    await store.record(PICKED)
    let found = await opened.database.findMany(calendarEvents, { orderBy: ['calendar_id', 'asc'] })
    assert.deepEqual(
      found.map((row) => row.calendar_name),
      ['Dříve', 'Schůzky'],
    )
  })

  it('forgets Meet only of the calendar that refused it', async () => {
    await store.recordWithoutMeet('akce')
    assert.equal((await store.find())?.hasMeet, true)
    await store.recordWithoutMeet('spolek')
    assert.deepEqual(await store.find(), { ...PICKED, hasMeet: false })
  })
})
