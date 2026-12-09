import * as assert from 'remix/assert'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import {
  createMeetingStore,
  hashToken,
  type MeetingStore,
  MEETINGS_PER_DAY,
  type NewMeeting,
  NOTICES_PER_DAY,
} from './meetings.server.ts'
import { createNoticeStore } from './notices.server.ts'

/* 23:30 in Prague on 1 December, half an hour before the day turns. */
const AT = Temporal.Instant.from('2026-12-01T22:30:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let counter = 0

function meeting(overrides: Partial<NewMeeting> = {}): NewMeeting {
  counter += 1
  return {
    areVotesVisible: true,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    invitees: [
      { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
      {
        email: EVA,
        kind: 'domain',
        name: 'Eva Králová',
        viaGroup: 'redakcni-rada@vednemesicnik.test',
      },
      { email: GUEST, kind: 'guest', name: null, viaGroup: null },
    ],
    organiser: JAKUB,
    place: '',
    slots: [Temporal.PlainDateTime.from('2026-12-08T18:00')],
    submissionKey: `submission-${counter}-abcdefgh`,
    title: 'Redakční rada · prosinec',
    ...overrides,
  }
}

async function rows(query: ReturnType<typeof sql>): Promise<Record<string, unknown>[]> {
  return (await opened!.database.exec(query)).rows ?? []
}

describe('the meetings', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    meetings = createMeetingStore(opened.database)
  })

  after(async () => {
    await opened?.close()
  })

  it('saves a meeting with its dates, its invitees once each and a pending invitation for all but the organiser', async () => {
    let result = await meetings.create(meeting())
    assert.equal(result.status, 'created')
    if (result.status !== 'created') return

    let found = await meetings.find(result.key)
    assert.ok(found)
    assert.equal(found.state, 'voting')
    assert.deepEqual(
      found.invitees.map((invitee) => [invitee.email, invitee.kind, invitee.viaGroup]),
      [
        [JAKUB, 'domain', null],
        [EVA, 'domain', 'redakcni-rada@vednemesicnik.test'],
        [GUEST, 'guest', null],
      ],
    )
    assert.deepEqual(
      found.slots.map((slot) => slot.startsAt.toString({ smallestUnit: 'minute' })),
      ['2026-12-08T18:00'],
    )
    assert.deepEqual(
      result.invitations.map((invitation) => [invitation.email, invitation.isGuest]),
      [
        [EVA, false],
        [GUEST, true],
      ],
    )
    let pending = await rows(sql`SELECT status FROM notices ORDER BY id`)
    assert.deepEqual(
      pending.map((row) => row['status']),
      ['pending', 'pending'],
    )
  })

  it('keeps a guest’s token only as its SHA-256', async () => {
    let result = await meetings.create(meeting())
    assert.equal(result.status, 'created')
    if (result.status !== 'created') return

    let token = result.invitations.find((invitation) => invitation.isGuest)?.token
    assert.ok(token)
    assert.equal(Buffer.from(token, 'base64url').length, 32)
    let links = await rows(sql`SELECT token_hash FROM guest_links`)
    assert.deepEqual(
      links.map((row) => row['token_hash']),
      [hashToken(token)],
    )
    let dump = JSON.stringify(await rows(sql`SELECT * FROM guest_links`))
    assert.doesNotMatch(dump, new RegExp(token))
    // A domain invitee has no link: they sign in.
    assert.equal(result.invitations.find((invitation) => !invitation.isGuest)?.token, null)
  })

  it('answers the meeting the first send saved when the same form comes again', async () => {
    let first = meeting()
    let created = await meetings.create(first)
    let again = await meetings.create({ ...first })
    assert.equal(created.status, 'created')
    assert.deepEqual(again, { key: (created as { key: string }).key, status: 'existing' })
    assert.equal((await rows(sql`SELECT key FROM meetings`)).length, 1)
  })

  it('refuses the eleventh meeting of a Prague day and takes one after midnight', async () => {
    for (let index = 0; index < MEETINGS_PER_DAY; index += 1) {
      assert.equal((await meetings.create(meeting())).status, 'created')
    }
    assert.equal((await meetings.create(meeting())).status, 'meeting-cap')
    let tomorrow = AT.add({ minutes: 30 })
    assert.equal((await meetings.create(meeting({ at: tomorrow }))).status, 'created')
  })

  it('counts the e-mails of the day before any leaves, so two saves cannot both slip under 300', async () => {
    let guests = (from: number, count: number) =>
      Array.from({ length: count }, (_, index) => ({
        email: `host${from + index}@external.test`,
        kind: 'guest' as const,
        name: null,
        viaGroup: null,
      }))
    let organiser = { email: JAKUB, kind: 'domain' as const, name: 'Jakub Novák', viaGroup: null }

    for (let index = 0; index < 5; index += 1) {
      let result = await meetings.create(
        meeting({ invitees: [organiser, ...guests(index * 59, 59)] }),
      )
      assert.equal(result.status, 'created')
    }
    // 295 so far: five more may go, six may not.
    let [refused, taken] = await Promise.all([
      meetings.create(meeting({ invitees: [organiser, ...guests(1000, 6)] })),
      meetings.create(meeting({ invitees: [organiser, ...guests(2000, 5)] })),
    ])
    assert.deepEqual(refused, { remaining: NOTICES_PER_DAY - 295, status: 'notice-cap' })
    assert.equal(taken.status, 'created')
    assert.deepEqual(
      await meetings.create(meeting({ invitees: [organiser, ...guests(3000, 1)] })),
      { remaining: 0, status: 'notice-cap' },
    )
  })

  it('marks an invitation sent or failed, and the meeting stays either way', async () => {
    let result = await meetings.create(meeting())
    if (result.status !== 'created') throw new Error('not created')
    let notices = createNoticeStore(opened!.database)
    let [first, second] = result.invitations
    await notices.mark(first!.noticeId, 'sent')
    await notices.mark(second!.noticeId, 'failed')
    let statuses = await rows(sql`SELECT status FROM notices ORDER BY id`)
    assert.deepEqual(
      statuses.map((row) => row['status']),
      ['sent', 'failed'],
    )
    assert.ok(await meetings.find(result.key))
  })

  it('keeps a domain name current and never names a guest', async () => {
    await meetings.create(meeting())
    await meetings.create(
      meeting({
        invitees: [
          { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
          { email: EVA, kind: 'domain', name: 'Eva Králová-Nová', viaGroup: null },
          { email: GUEST, kind: 'guest', name: 'Typed by the organiser', viaGroup: null },
        ],
      }),
    )
    let people = await rows(sql`SELECT email, name FROM people ORDER BY email`)
    assert.deepEqual(
      people.map((row) => [row['email'], row['name']]),
      [
        [EVA, 'Eva Králová-Nová'],
        [JAKUB, 'Jakub Novák'],
        [GUEST, null],
      ],
    )
  })

  it('finds nothing for an unknown key', async () => {
    assert.equal(await meetings.find('nothing-here'), null)
  })
})
