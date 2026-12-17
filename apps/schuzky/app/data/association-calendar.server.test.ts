import { migrateDatabase, openDatabase } from './database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createAssociationCalendarStore } from './association-calendar.server.ts'

const PICKED = { hasMeet: true, id: 'spolek', name: 'Schůzky' }
const AT = '2026-12-01T12:00:00Z'

describe('createAssociationCalendarStore', () => {
  let opened: ReturnType<typeof openDatabase>
  let store: ReturnType<typeof createAssociationCalendarStore>

  beforeEach(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    store = createAssociationCalendarStore(opened.database)
    await opened.database.exec(
      sql`INSERT INTO association_calendar (id, calendar_id, name, has_meet, chosen_at)
        VALUES (1, ${PICKED.id}, ${PICKED.name}, 1, ${AT})`,
    )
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
    await opened.database.exec(
      sql`INSERT INTO meetings (key, title, description, place, has_meet, duration_minutes,
          organiser_email, are_votes_visible, deadline, state, created_at, submission_key)
        VALUES ('schuzka', 'Schůze', '', '', 1, 60, 'jakub.novak@vednemesicnik.test', 1,
          '2026-12-07', 'confirmed', ${AT}, 'submission-abcdefgh')`,
    )
    for (let id of ['spolek', 'akce']) {
      await opened.database.exec(
        sql`INSERT INTO calendar_events (id, meeting_key, calendar, calendar_id, calendar_name, event_id,
            request_id, status, starts_at, ends_at, has_meet, attempted_at, deleted_at)
          VALUES (${newRowId()}, 'schuzka', 'association', ${id}, 'Dříve', ${`udalost-${id}`}, ${id}, 'created',
            '2026-12-10T18:00', '2026-12-10T19:00', 0, ${AT}, ${id === 'akce' ? AT : null})`,
      )
    }
    await store.record(PICKED)
    let found = await opened.database.exec(
      sql`SELECT calendar_name FROM calendar_events ORDER BY calendar_id`,
    )
    assert.deepEqual(
      found.rows?.map((row) => row['calendar_name']),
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
