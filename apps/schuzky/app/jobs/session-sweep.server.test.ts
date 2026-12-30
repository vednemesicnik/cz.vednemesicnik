import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import {
  createPeopleStore,
  type PeopleStore,
} from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { nameInvitedPerson } from '../data/invited-people.server.ts'
import { createMeetingStore } from '../data/meetings.server.ts'
import { invitedPeople, invitees, meetings, people, sessions } from '../data/schema.generated.ts'
import { stamp } from '../domain/time.ts'
import { createOrganiserNameOf } from '../mail/organiser-name.ts'
import { sweepSessions } from './session-sweep.server.ts'

/* 3:00 on 14 December in Prague. */
const NIGHT = Temporal.Instant.from('2026-12-14T02:00:00Z')
const LONG_AGO = NIGHT.subtract({ hours: 24 * 20 })

let opened: OpenDatabase
let peopleStore: PeopleStore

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
  await database.create(invitedPeople, { email: invitee, kind: 'domain' })
  await database.create(invitees, { email: invitee, id: newRowId(), meeting_key: 'm-1' })
}

describe('the nightly sweep of sign-ins', () => {
  beforeEach(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    peopleStore = createPeopleStore(opened.database)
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

  it('deletes whoever no session and no administrator names, a meeting of theirs or not', async () => {
    let names = ['admin', 'expired', 'former', 'invited', 'nobody', 'organiser', 'signed-in']
    let address = (name: string) => `${name}@vednemesicnik.test`
    for (let name of names) await peopleStore.recordSignIn(address(name), name, LONG_AGO)
    let administrators = createAdministratorStore(opened.database)
    await administrators.seedFirst(address('former'), LONG_AGO)
    /* Removed since, but on the list as who added the other one. */
    await administrators.add(address('former'), address('admin'), LONG_AGO)
    let [former] = await administrators.list()
    await administrators.remove(address('admin'), former!.id)
    await addSession('s-1', address('signed-in'), NIGHT.add({ hours: 1 }))
    await addSession('s-2', address('expired'), NIGHT.subtract({ hours: 1 }))
    await addMeeting(address('organiser'), address('invited'))

    await sweepSessions(opened.database, NIGHT)

    let left = await opened.database.findMany(people, { orderBy: ['email', 'asc'] })
    assert.deepEqual(
      left.map((person) => person.email),
      ['admin', 'former', 'signed-in'].map(address),
    )
  })

  it('leaves a meeting the name its organiser signed in under', async () => {
    let [eva, jakub] = ['eva.mala@vednemesicnik.test', 'jakub.novak@vednemesicnik.test']
    await addMeeting(eva, eva)
    await opened.database.create(invitedPeople, { email: jakub, kind: 'domain', name: 'Jakub' })
    await opened.database.create(invitees, { email: jakub, id: newRowId(), meeting_key: 'm-1' })
    await peopleStore.recordSignIn(eva, 'Eva Malá', LONG_AGO)
    await nameInvitedPerson(opened.database, eva, 'Eva Malá')
    /* A later sign-in to which Google gave no name. */
    await nameInvitedPerson(opened.database, eva, eva)

    await sweepSessions(opened.database, NIGHT)

    assert.equal(await peopleStore.find(eva), null)
    let store = createMeetingStore(opened.database)
    let { rows } = await store.archive(jakub, { page: 1 }, NIGHT)
    assert.equal(rows[0]?.organiserName, 'Eva Malá')
    let meeting = await store.find('m-1', NIGHT)
    assert.equal(await createOrganiserNameOf({ people: peopleStore })(meeting!), 'Eva Malá')
  })
})
