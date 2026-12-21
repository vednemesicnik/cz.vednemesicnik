import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { invitees, meetings, people, sessions, users } from '../data/schema.generated.ts'
import { createUserStore, type UserStore } from '../data/users.server.ts'
import { stamp } from '../domain/time.ts'
import { sweepSessions } from './session-sweep.server.ts'

/* 3:00 on 14 December in Prague. */
const NIGHT = Temporal.Instant.from('2026-12-14T02:00:00Z')
const LONG_AGO = NIGHT.subtract({ hours: 24 * 20 })

let opened: OpenDatabase
let userStore: UserStore

async function addSession(id: string, email: string | null, expiresAt: Temporal.Instant) {
  await opened.database.create(sessions, {
    created_at: stamp(LONG_AGO),
    data: '{}',
    email,
    expires_at: stamp(expiresAt),
    id,
    last_seen_at: stamp(LONG_AGO),
  })
}

/** A meeting with its organiser and one more invitee. */
async function addMeeting(organiser: string, invitee: string) {
  let { database } = opened
  await database.create(meetings, {
    are_votes_visible: true,
    created_at: stamp(LONG_AGO),
    deadline: '2026-12-01',
    description: '',
    duration_minutes: 60,
    has_meet: false,
    key: 'm-1',
    organiser_email: organiser,
    place: '',
    state: 'past',
    submission_key: 's-1',
    title: 'Výbor',
  })
  await database.create(people, { email: invitee, kind: 'domain' })
  await database.create(invitees, { email: invitee, id: newRowId(), meeting_key: 'm-1' })
}

describe('the nightly sweep of sign-ins', () => {
  beforeEach(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    userStore = createUserStore(opened.database)
  })

  afterEach(async () => {
    await opened.close()
  })

  it('deletes the sessions that expired and keeps the rest', async () => {
    await addSession('gone', null, NIGHT)
    await addSession('kept', null, NIGHT.add({ seconds: 1 }))
    await sweepSessions(opened.database, NIGHT)
    let left = await opened.database.findMany(sessions)
    assert.deepEqual(
      left.map((session) => session.id),
      ['kept'],
    )
  })

  it('deletes a user without a session, a meeting and the role, and nobody else', async () => {
    let names = ['admin', 'expired', 'former', 'invited', 'nobody', 'organiser', 'signed-in']
    let address = (name: string) => `${name}@vednemesicnik.test`
    for (let name of names) await userStore.recordSignIn(address(name), name, LONG_AGO)
    await userStore.seedInitialAdmin(address('admin'), LONG_AGO)
    /* Added in Settings, removed again and never signed in. */
    await userStore.addAdministrator(address('admin'), address('added'), LONG_AGO)
    let added = await userStore.find(address('added'))
    await userStore.removeAdministrator(address('admin'), added?.id ?? '')
    /* Added and still an administrator, though never signed in. */
    await userStore.addAdministrator(address('admin'), address('waiting'), LONG_AGO)
    await addSession('s-1', address('signed-in'), NIGHT.add({ hours: 1 }))
    await addSession('s-2', address('expired'), NIGHT.subtract({ hours: 1 }))
    await addMeeting(address('organiser'), address('invited'))

    await sweepSessions(opened.database, NIGHT)

    let left = await opened.database.findMany(users, { orderBy: ['email', 'asc'] })
    assert.deepEqual(
      left.map((user) => user.email),
      ['admin', 'invited', 'organiser', 'signed-in', 'waiting'].map(address),
    )
  })

  it('leaves somebody whose sign-in is still being finished', async () => {
    await userStore.recordSignIn('eva.mala@vednemesicnik.test', 'Eva Malá', NIGHT)
    await sweepSessions(opened.database, NIGHT.add({ seconds: 5 }))
    assert.equal(await opened.database.count(users), 1)
  })
})
