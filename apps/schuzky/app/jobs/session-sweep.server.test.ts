import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createUserStore, type UserStore } from '../data/users.server.ts'
import { stamp } from '../domain/time.ts'
import { sweepSessions } from './session-sweep.server.ts'

/* 3:00 on 14 December in Prague. */
const NIGHT = Temporal.Instant.from('2026-12-14T02:00:00Z')
const LONG_AGO = NIGHT.subtract({ hours: 24 * 20 })

let opened: OpenDatabase
let users: UserStore

async function addSession(id: string, email: string | null, expiresAt: Temporal.Instant) {
  await opened.database.exec(
    sql`INSERT INTO sessions (id, email, data, created_at, expires_at, last_seen_at)
      VALUES (${id}, ${email}, '{}', ${stamp(LONG_AGO)}, ${stamp(expiresAt)}, ${stamp(LONG_AGO)})`,
  )
}

/** A meeting with its organiser and one more invitee. */
async function addMeeting(organiser: string, invitee: string) {
  let { database } = opened
  await database.exec(
    sql`INSERT INTO meetings (key, organiser_email, title, description, place, duration_minutes,
        has_meet, are_votes_visible, deadline, state, created_at, submission_key)
      VALUES ('m-1', ${organiser}, 'Výbor', '', '', 60, 0, 1, '2026-12-01', 'past',
        ${stamp(LONG_AGO)}, 's-1')`,
  )
  await database.exec(sql`INSERT INTO people (email, kind) VALUES (${invitee}, 'domain')`)
  await database.exec(
    sql`INSERT INTO invitees (id, meeting_key, email) VALUES (${newRowId()}, 'm-1', ${invitee})`,
  )
}

async function left(query: ReturnType<typeof sql>): Promise<unknown[]> {
  return ((await opened.database.exec(query)).rows ?? []).map((row) => Object.values(row)[0])
}

describe('the nightly sweep of sign-ins', () => {
  beforeEach(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    users = createUserStore(opened.database)
  })

  afterEach(async () => {
    await opened.close()
  })

  it('deletes the sessions that expired and keeps the rest', async () => {
    await addSession('gone', null, NIGHT)
    await addSession('kept', null, NIGHT.add({ seconds: 1 }))
    await sweepSessions(opened.database, NIGHT)
    assert.deepEqual(await left(sql`SELECT id FROM sessions`), ['kept'])
  })

  it('deletes a user without a session, a meeting and the role, and nobody else', async () => {
    let names = ['admin', 'expired', 'former', 'invited', 'nobody', 'organiser', 'signed-in']
    let address = (name: string) => `${name}@vednemesicnik.test`
    for (let name of names) await users.recordSignIn(address(name), name, LONG_AGO)
    await users.seedInitialAdmin(address('admin'), LONG_AGO)
    /* Added in Settings, removed again and never signed in. */
    await users.addAdministrator(address('admin'), address('added'), LONG_AGO)
    let added = await users.find(address('added'))
    await users.removeAdministrator(address('admin'), added?.id ?? '')
    /* Added and still an administrator, though never signed in. */
    await users.addAdministrator(address('admin'), address('waiting'), LONG_AGO)
    await addSession('s-1', address('signed-in'), NIGHT.add({ hours: 1 }))
    await addSession('s-2', address('expired'), NIGHT.subtract({ hours: 1 }))
    await addMeeting(address('organiser'), address('invited'))

    await sweepSessions(opened.database, NIGHT)

    assert.deepEqual(
      await left(sql`SELECT email FROM users ORDER BY email`),
      ['admin', 'invited', 'organiser', 'signed-in', 'waiting'].map(address),
    )
  })

  it('leaves somebody whose sign-in is still being finished', async () => {
    await users.recordSignIn('eva.mala@vednemesicnik.test', 'Eva Malá', NIGHT)
    await sweepSessions(opened.database, NIGHT.add({ seconds: 5 }))
    assert.equal((await left(sql`SELECT email FROM users`)).length, 1)
  })
})
