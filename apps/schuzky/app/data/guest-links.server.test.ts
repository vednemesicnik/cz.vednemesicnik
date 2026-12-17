import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import {
  createGuestLinkStore,
  LINK_AGAIN_PER_DAY,
  type GuestLinkStore,
} from './guest-links.server.ts'
import {
  createMeetingStore,
  type Meeting,
  type MeetingStore,
  NOTICES_PER_DAY,
} from './meetings.server.ts'

const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let links: GuestLinkStore

/** A meeting voting on 8 December, and the guest's token from the invitation. */
async function created(): Promise<{ meeting: Meeting; token: string }> {
  let result = await meetings.create({
    areVotesVisible: true,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: false,
    invitees: [
      { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
      { email: EVA, kind: 'domain', name: 'Eva Králová', viaGroup: null },
      { email: GUEST, kind: 'guest', name: null, viaGroup: null },
    ],
    organiser: JAKUB,
    place: '',
    slots: [Temporal.PlainDateTime.from('2026-12-08T18:00')],
    submissionKey: 'submission-guest-links',
    title: 'Redakční rada · prosinec',
  })
  if (result.status !== 'created') throw new Error(result.status)
  let token = result.invitations.find((invitation) => invitation.email === GUEST)?.token ?? ''
  let meeting = await meetings.find(result.key, AT)
  if (meeting === null) throw new Error('no meeting')
  return { meeting, token }
}

describe('the guest links', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    meetings = createMeetingStore(opened.database)
    links = createGuestLinkStore(opened.database)
  })

  after(async () => {
    await opened?.close()
  })

  it('opens the meeting to the guest the token names, until 14 days after its last date', async () => {
    let { meeting, token } = await created()
    let access = await links.resolve(meeting, token, AT)
    assert.equal(access.status, 'open')
    if (access.status !== 'open') return
    assert.equal(access.email, GUEST)
    assert.deepEqual(access.endsAt, Temporal.Instant.from('2026-12-22T18:30:00Z'))

    assert.deepEqual(await links.resolve(meeting, token, access.endsAt), {
      ending: { reason: 'voting-over' },
      status: 'ended',
    })
    assert.deepEqual(await links.resolve({ ...meeting, state: 'cancelled' }, token, AT), {
      ending: { reason: 'cancelled' },
      status: 'ended',
    })
  })

  it('knows no token of another meeting, a made-up one or one of the wrong shape', async () => {
    let { meeting, token } = await created()
    let other = { ...meeting, key: 'another-meeting' }
    assert.deepEqual(await links.resolve(other, token, AT), { status: 'unknown' })
    assert.deepEqual(await links.resolve(meeting, 'A'.repeat(43), AT), { status: 'unknown' })
    assert.deepEqual(await links.resolve(meeting, `${token}x`, AT), { status: 'unknown' })
  })

  it('replaces a guest’s link with a new one and a link-again e-mail, revoking the old', async () => {
    let { meeting, token } = await created()
    let result = await links.replace({ at: AT, email: GUEST, meeting })
    assert.equal(result.status, 'replaced')
    if (result.status !== 'replaced') return

    assert.deepEqual(await links.resolve(meeting, token, AT), { status: 'revoked' })
    assert.equal((await links.resolve(meeting, result.token, AT)).status, 'open')
    let notices = await opened!.database.exec(
      sql`SELECT kind, status FROM notices WHERE id = ${result.noticeId}`,
    )
    assert.deepEqual(notices.rows, [{ kind: 'link-again', status: 'pending' }])
  })

  it('sends nothing for a domain invitee, a stranger, an ended meeting or past the organiser’s cap', async () => {
    let { meeting } = await created()
    assert.deepEqual(await links.replace({ at: AT, email: EVA, meeting }), {
      status: 'not-invited',
    })
    assert.deepEqual(await links.replace({ at: AT, email: 'nikdo@external.test', meeting }), {
      status: 'not-invited',
    })
    assert.deepEqual(
      await links.replace({ at: AT, email: GUEST, meeting: { ...meeting, state: 'past' } }),
      { status: 'ended' },
    )

    let guest = meeting.invitees.find((invitee) => invitee.email === GUEST)!
    for (let index = 0; index < NOTICES_PER_DAY; index += 1) {
      await opened!.database.exec(
        sql`INSERT INTO notices (id, mail_key, meeting_key, invitee_id, organiser_email, kind, status,
            created_at)
          VALUES (${newRowId()}, ${newRowId()}, ${meeting.key}, ${guest.id}, ${JAKUB}, 'reminder', 'sent',
            '2026-12-01T08:00:00.000Z')`,
      )
    }
    assert.deepEqual(await links.replace({ at: AT, email: GUEST, meeting }), {
      status: 'notice-cap',
    })
  })

  it('sends a guest’s link again three times in 24 hours, then nothing until a day has passed', async () => {
    let { meeting } = await created()
    for (let index = 0; index < LINK_AGAIN_PER_DAY; index += 1) {
      let at = AT.add({ hours: index })
      assert.equal((await links.replace({ at, email: GUEST, meeting })).status, 'replaced')
    }
    assert.deepEqual(await links.replace({ at: AT.add({ hours: 23 }), email: GUEST, meeting }), {
      status: 'link-cap',
    })
    let next = await links.replace({ at: AT.add({ hours: 24, minutes: 1 }), email: GUEST, meeting })
    assert.equal(next.status, 'replaced')
  })
})
