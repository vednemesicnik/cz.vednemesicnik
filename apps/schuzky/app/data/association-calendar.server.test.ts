import { migrateDatabase, openDatabase } from './database.server.ts'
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

  it('forgets Meet only of the calendar that refused it', async () => {
    await store.recordWithoutMeet('akce')
    assert.equal((await store.find())?.hasMeet, true)
    await store.recordWithoutMeet('spolek')
    assert.deepEqual(await store.find(), { ...PICKED, hasMeet: false })
  })
})
