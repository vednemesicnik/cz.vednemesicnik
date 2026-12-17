import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { FAKE_CALENDAR } from '../calendar/fake-calendar.server.ts'
import { createCalendarEventStore, IN_FLIGHT } from './calendar-events.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createGuestLinkStore } from './guest-links.server.ts'
import {
  createMeetingStore,
  type Meeting,
  type MeetingStore,
  NOTICES_PER_DAY,
} from './meetings.server.ts'

/* Cancelling a meeting before its date is confirmed (`14q`). */

/* 1 December in Prague; voting runs until 7 December. */
const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const LENKA = 'lenka.svobodova@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let key: string
let invitationToken: string

async function found(at = AT): Promise<Meeting> {
  let meeting = await meetings.find(key, at)
  if (meeting === null) throw new Error('no meeting')
  return meeting
}

async function created(invitees = [EVA, LENKA, GUEST]): Promise<void> {
  let result = await meetings.create({
    areVotesVisible: true,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: false,
    invitees: [JAKUB, ...invitees].map((email) => ({
      email,
      kind: email === GUEST ? ('guest' as const) : ('domain' as const),
      name: null,
      viaGroup: null,
    })),
    organiser: JAKUB,
    place: '',
    slots: [
      Temporal.PlainDateTime.from('2026-12-08T18:00'),
      Temporal.PlainDateTime.from('2026-12-09T18:00'),
    ],
    submissionKey: `submission-cancel-${invitees.length}-abcd`,
    title: 'Redakční rada · prosinec',
  })
  if (result.status !== 'created') throw new Error(result.status)
  key = result.key
  invitationToken = result.invitations.find(({ email }) => email === GUEST)?.token ?? ''
}

function cancel(at = AT) {
  return meetings.cancel({ at, dropping: null, key })
}

async function notices(kind: string): Promise<number> {
  let counted = await opened!.database.exec(
    sql`SELECT COUNT(*) AS n FROM notices WHERE meeting_key = ${key} AND kind = ${kind}`,
  )
  return Number(counted.rows?.[0]?.['n'])
}

beforeEach(async () => {
  await opened?.close()
  opened = openDatabase(':memory:')
  await migrateDatabase(opened.database)
  meetings = createMeetingStore(opened.database)
  await created()
})

after(async () => {
  await opened?.close()
  opened = undefined
})

describe('cancelling a meeting', () => {
  it('keeps the dates and the votes, stores when, and writes to everybody but the organiser', async () => {
    let before = await found()
    let voter = before.invitees.find(({ email }) => email === EVA)!
    let choices = new Map(before.slots.map((slot) => [slot.id, 'yes' as const]))
    await meetings.vote({ at: AT, choices, inviteeId: voter.id, key })

    let result = await cancel()
    if (result.status !== 'cancelled') throw new Error(result.status)
    assert.deepEqual(
      result.cancellations.map(({ email, token }) => [email, token !== null]),
      [
        [EVA, false],
        [LENKA, false],
        [GUEST, true],
      ],
    )
    let meeting = await found()
    assert.equal(meeting.state, 'cancelled')
    assert.equal(meeting.cancelledAt?.toString(), AT.toString())
    assert.equal(meeting.slots.length, 2)
    assert.equal(meeting.votes.length, 2)
  })

  it('cancels a meeting waiting for its date, read so from the day after the deadline', async () => {
    let later = AT.add({ hours: 24 * 7 })
    assert.equal((await found(later)).state, 'pick')
    assert.equal((await cancel(later)).status, 'cancelled')
    assert.equal((await found(later)).cancelledAt?.toString(), later.toString())
  })

  it('cancels once: a second answer finds nothing to cancel and writes to nobody', async () => {
    let answers = await Promise.all([cancel(), cancel(AT.add({ seconds: 1 }))])
    assert.deepEqual(answers.map(({ status }) => status).sort(), ['cancelled', 'not-open'])
    assert.equal(await notices('cancellation'), 3)
    assert.equal((await found()).cancelledAt?.toString(), AT.toString())
  })

  it('refuses a confirmed meeting, whose event would stay in the calendar', async () => {
    await opened!.database.exec(sql`UPDATE meetings SET state = 'confirmed' WHERE key = ${key}`)
    assert.deepEqual(await cancel(), { status: 'not-open' })
    assert.equal((await found()).state, 'confirmed')
    assert.equal(await notices('cancellation'), 0)
  })

  it('writes past the organiser’s e-mails of the day, and counts in them', async () => {
    await opened!.database.exec(
      sql`WITH RECURSIVE counter(n) AS
          (SELECT 1 UNION ALL SELECT n + 1 FROM counter WHERE n < ${NOTICES_PER_DAY})
        INSERT INTO notices (id, mail_key, meeting_key, invitee_id, organiser_email, kind, status, created_at)
        SELECT 'c' || substr(lower(hex(randomblob(12))), 1, 23), 'c' || substr(lower(hex(randomblob(12))), 1, 23), ${key}, (SELECT id FROM invitees WHERE meeting_key = ${key} ORDER BY rowid LIMIT 1), ${JAKUB},
          'invitation', 'sent', ${AT.toString({ smallestUnit: 'millisecond' })}
        FROM counter`,
    )
    let result = await cancel()
    assert.equal(result.status === 'cancelled' && result.cancellations.length, 3)
    assert.equal(await notices('cancellation'), 3)
  })

  it('cancels a meeting nobody else is invited to, writing to nobody', async () => {
    await created([])
    assert.deepEqual(await cancel(), { cancellations: [], status: 'cancelled' })
  })

  it('opens the old and the new guest link for 14 days after the cancellation', async () => {
    let links = createGuestLinkStore(opened!.database)
    let result = await cancel()
    if (result.status !== 'cancelled') throw new Error(result.status)
    let token = result.cancellations.find(({ email }) => email === GUEST)?.token ?? ''
    assert.notEqual(token, invitationToken)
    let meeting = await found()
    for (let each of [invitationToken, token]) {
      let access = await links.resolve(meeting, each, AT.add({ hours: 24 * 13 }))
      assert.equal(access.status, 'open')
      assert.deepEqual(await links.resolve(meeting, each, AT.add({ hours: 24 * 15 })), {
        ending: { reason: 'cancelled' },
        status: 'ended',
      })
    }
  })
})

describe('cancelling beside a confirmation that is not settled', () => {
  async function attempt() {
    let events = createCalendarEventStore(opened!.database)
    let slotId = (await found()).slots[0]!.id
    await events.begin({ at: AT, calendar: FAKE_CALENDAR, hasMeet: false, key, slotId })
    let pending = await events.pending(key)
    if (pending === null) throw new Error('no attempt')
    let dropping = { attemptedAt: pending.attemptedAt, eventId: pending.eventId }
    return { dropping, events, slotId }
  }

  it('cancels nothing while the attempt stands, and drops it once settled', async () => {
    let { dropping, events } = await attempt()
    assert.deepEqual(await cancel(), { status: 'confirming' })
    assert.equal((await found()).state, 'voting')
    assert.equal(await notices('cancellation'), 0)

    assert.equal((await meetings.cancel({ at: AT, dropping, key })).status, 'cancelled')
    assert.equal(await events.pending(key), null)
  })

  it('cancels nothing when the attempt was sent again after the caller settled it', async () => {
    let { dropping, events, slotId } = await attempt()
    let later = AT.add(IN_FLIGHT)
    await events.begin({
      at: later,
      calendar: FAKE_CALENDAR,
      hasMeet: false,
      key,
      retaking: dropping.eventId,
      slotId,
    })

    assert.deepEqual(await meetings.cancel({ at: later, dropping, key }), { status: 'confirming' })
    assert.equal((await found()).state, 'voting')
    assert.notEqual(await events.pending(key), null)
  })

  it('lets no confirmation begin once the meeting is cancelled', async () => {
    let events = createCalendarEventStore(opened!.database)
    let slotId = (await found()).slots[0]!.id
    await cancel()
    let begun = await events.begin({ at: AT, calendar: FAKE_CALENDAR, hasMeet: false, key, slotId })
    assert.equal(begun.status, 'not-open')
    assert.equal(await events.pending(key), null)
  })
})
