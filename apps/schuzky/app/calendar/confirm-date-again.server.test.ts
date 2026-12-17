import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import {
  ATTEMPT_SETTLES_AFTER,
  type CalendarEventStore,
  createCalendarEventStore,
  IN_FLIGHT,
} from '../data/calendar-events.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createEventDeleteStore, type EventDeleteStore } from '../data/event-delete.server.ts'
import { createMeetingStore, type MeetingStore } from '../data/meetings.server.ts'
import { createDateConfirmation, type DateConfirmation } from './confirm-date.server.ts'
import {
  createFakeCalendar,
  FAKE_CALENDAR,
  FAKE_PICK,
  type FakeCalendar,
} from './fake-calendar.server.ts'

/* 1 December in Prague; voting runs until 7 December, the dates are on 10 and 11 December. */
const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const DEADLINE = Temporal.PlainDate.from('2026-12-07')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const GUEST = 'petra.dvorakova@external.test'
const ORIGIN = 'https://schuzky.vednemesicnik.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let events: CalendarEventStore
let eventDeletes: EventDeleteStore
let fake: FakeCalendar
let confirmation: DateConfirmation
let counter = 0

async function created(): Promise<{ key: string; slots: string[] }> {
  counter += 1
  let result = await meetings.create({
    areVotesVisible: true,
    at: AT,
    deadline: DEADLINE,
    description: 'Program: rozpočet.',
    durationMinutes: 90,
    hasMeet: true,
    hasOpenLink: false,
    invitees: [
      { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
      { email: EVA, kind: 'domain', name: 'Eva Králová', viaGroup: null },
      { email: GUEST, kind: 'guest', name: null, viaGroup: null },
    ],
    organiser: JAKUB,
    place: 'Klubovna spolku',
    slots: [
      Temporal.PlainDateTime.from('2026-12-10T18:00'),
      Temporal.PlainDateTime.from('2026-12-11T18:00'),
    ],
    submissionKey: `submission-${counter}-abcdefgh`,
    title: 'Schůze výboru',
  })
  assert.equal(result.status, 'created')
  let key = result.status === 'created' ? result.key : ''
  let found = (await meetings.find(key, AT))!
  return { key, slots: found.slots.map((slot) => slot.id) }
}

async function rows(key: string): Promise<number> {
  let found = await opened!.database.exec(
    sql`SELECT COUNT(*) AS n FROM calendar_events WHERE meeting_key = ${key}`,
  )
  return Number(found.rows?.[0]?.['n'])
}

describe('sending an attempt to confirm again', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    meetings = createMeetingStore(opened.database)
    events = createCalendarEventStore(opened.database)
    eventDeletes = createEventDeleteStore(opened.database)
    fake = createFakeCalendar()
    confirmation = createDateConfirmation({
      associationCalendar: FAKE_PICK,
      calendar: fake.calendar,
      eventDeletes,
      events,
      meetings,
      origin: ORIGIN,
    })
  })

  after(async () => {
    await opened?.close()
    opened = undefined
  })

  it('sends the earlier attempt again as it was when Google never held its id', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let first = fake.events[0]!.asked
    fake.forget(first.id)

    fake.setMode('answers')
    let result = await confirmation.confirm({
      at: AT.add(IN_FLIGHT),
      hasMeet: false,
      key,
      slotId: slots[1]!,
    })
    assert.equal(result.status, 'confirmed')
    assert.equal(
      result.status === 'confirmed' && result.startsAt.toString(),
      first.start.toString(),
    )
    assert.equal(fake.events.length, 1)
    assert.equal(fake.events[0]!.asked.id, first.id)
    assert.equal(fake.events[0]!.asked.hasMeet, true)
    let meeting = (await meetings.find(key, AT.add(IN_FLIGHT)))!
    assert.equal(meeting.confirmedEvent?.slotId, slots[0])
    assert.equal(meeting.confirmedEvent?.hasMeet, true)
    assert.equal(await rows(key), 1)
  })

  it('makes one event when the earlier insert lands while it is sent again', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let first = fake.events[0]!.asked
    fake.forget(first.id)
    fake.setMode('answers')

    /* The earlier insert reaches Google between the read and the second insert. */
    let late = createDateConfirmation({
      associationCalendar: FAKE_PICK,
      calendar: {
        async insert(event) {
          await fake.calendar.insert(first)
          return fake.calendar.insert(event)
        },
        read: fake.calendar.read,
      },
      eventDeletes,
      events,
      meetings,
      origin: ORIGIN,
    })
    let later = AT.add(IN_FLIGHT)
    let result = await late.confirm({ at: later, hasMeet: false, key, slotId: slots[1]! })
    assert.equal(result.status, 'lost')
    assert.equal(fake.events.length, 1)

    let again = await confirmation.confirm({
      at: later.add(IN_FLIGHT),
      hasMeet: false,
      key,
      slotId: slots[1]!,
    })
    assert.equal(again.status, 'confirmed')
    let meeting = (await meetings.find(key, later.add(IN_FLIGHT)))!
    assert.equal(meeting.confirmedEvent?.startsAt.toString(), first.start.toString())
    assert.equal(meeting.confirmedEvent?.slotId, slots[0])
    assert.equal(meeting.confirmedEvent?.hasMeet, true)
  })

  it('keeps an attempt whose second sending is refused while the first may still land', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let first = fake.events[0]!.asked
    fake.forget(first.id)

    /* Refused for now, and refused for good in a calendar the app may only read. */
    let readOnly = createFakeCalendar({ accessTo: () => ({ canWrite: false, hasMeet: true }) })
    fake.setMode('refuses')
    for (let { calendar } of [fake, readOnly]) {
      let refused = createDateConfirmation({
        associationCalendar: FAKE_PICK,
        calendar,
        eventDeletes,
        events,
        meetings,
        origin: ORIGIN,
      })
      let request = { at: AT.add(IN_FLIGHT), hasMeet: true, key, slotId: slots[1]! }
      assert.deepEqual(await refused.confirm(request), { status: 'lost' })
      assert.equal((await events.pending(key))?.attemptedAt.toString(), AT.toString())
    }

    /* It lands after all, and the meeting has one event. */
    fake.setMode('answers')
    await fake.calendar.insert(first)
    let soon = AT.add(IN_FLIGHT).add({ seconds: 1 })
    let found = await confirmation.confirm({ at: soon, hasMeet: true, key, slotId: slots[1]! })
    assert.equal(found.status, 'confirmed')
    assert.equal(fake.events.length, 1)
  })

  it('counts from the last sending that lost its answer', async () => {
    let { key, slots } = await created()
    fake.setMode('drops')
    let request = { hasMeet: true, key, slotId: slots[0]! }
    let second = AT.add({ minutes: 2 })
    for (let at of [AT, second]) {
      assert.deepEqual(await confirmation.confirm({ ...request, at }), { status: 'lost' })
    }
    fake.setMode('refuses')
    let soon = await confirmation.confirm({ ...request, at: AT.add(ATTEMPT_SETTLES_AFTER) })
    assert.deepEqual(soon, { status: 'lost' })
    let later = await confirmation.confirm({ ...request, at: second.add(ATTEMPT_SETTLES_AFTER) })
    assert.equal(later.status, 'failed')
  })

  it('begins no other attempt while one whose date has begun may still land', async () => {
    let { key, slots } = await created()
    let start = Temporal.Instant.from('2026-12-10T17:00:00Z')
    let sent = start.subtract({ seconds: 30 })
    fake.setMode('drops')
    await confirmation.confirm({ at: sent, hasMeet: true, key, slotId: slots[0]! })
    fake.setMode('answers')
    let request = { hasMeet: true, key, slotId: slots[1]! }
    let soon = await confirmation.confirm({ ...request, at: start.add({ minutes: 1 }) })
    assert.deepEqual(soon, { status: 'lost' })
    assert.equal(fake.events.length, 0)

    let later = await confirmation.confirm({ ...request, at: sent.add(ATTEMPT_SETTLES_AFTER) })
    assert.equal(later.status, 'confirmed')
    assert.equal(fake.events.length, 1)
  })

  it('drops an attempt refused again once the first sending can no longer land', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    fake.forget(fake.events[0]!.asked.id)
    fake.setMode('refuses')
    let request = { at: AT.add(ATTEMPT_SETTLES_AFTER), hasMeet: true, key, slotId: slots[0]! }
    assert.deepEqual(await confirmation.confirm(request), { reason: 'refused', status: 'failed' })
    assert.equal(await rows(key), 0)
  })

  describe('when the calendar of an earlier attempt turns out to have no Meet', () => {
    const OTHER = { ...FAKE_CALENDAR, id: 'akce@group.calendar.vednemesicnik.test' }

    /** An attempt with a link whose answer was lost, and the confirmation that meets the refusal. */
    async function refusing(picked = FAKE_CALENDAR) {
      let { key, slots } = await created()
      fake.setMode('loses')
      await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
      let first = fake.events[0]!.asked.id
      fake.forget(first)

      let calendars = createFakeCalendar({
        accessTo: (id) => ({ canWrite: true, hasMeet: id === OTHER.id }),
      })
      let recorded: string[] = []
      let later = createDateConfirmation({
        associationCalendar: {
          find: async () => picked,
          recordWithoutMeet: async (id) => void recorded.push(id),
        },
        calendar: calendars.calendar,
        eventDeletes,
        events,
        meetings,
        origin: ORIGIN,
      })
      return { calendars, first, key, later, recorded, slots }
    }

    it('remembers it, and confirms without the link once the attempt is settled', async () => {
      let { calendars, first, key, later, recorded, slots } = await refusing()
      let request = { hasMeet: false, key, slotId: slots[1]! }
      let soon = await later.confirm({ ...request, at: AT.add(IN_FLIGHT) })
      assert.deepEqual(soon, { status: 'lost' })
      assert.deepEqual(recorded, [FAKE_CALENDAR.id])

      let at = AT.add(ATTEMPT_SETTLES_AFTER)
      assert.equal((await later.confirm({ ...request, at })).status, 'confirmed')
      assert.equal(calendars.events.length, 1)
      assert.notEqual(calendars.events[0]!.asked.id, first)
      let meeting = (await meetings.find(key, at))!
      assert.equal(meeting.confirmedEvent?.slotId, slots[1])
    })

    it('has the date confirmed once more, into the calendar picked since', async () => {
      let { calendars, key, later, slots } = await refusing(OTHER)
      let at = AT.add(ATTEMPT_SETTLES_AFTER)
      let request = { at, hasMeet: true, key, slotId: slots[0]! }
      assert.deepEqual(await later.confirm(request), { reason: 'refused', status: 'failed' })
      assert.equal(calendars.events.length, 0)
      let result = await later.confirm(request)
      assert.equal(result.status, 'confirmed')
      assert.equal(calendars.events.length, 1)
      assert.equal(calendars.events[0]!.asked.calendarId, OTHER.id)
      assert.equal(calendars.events[0]!.asked.hasMeet, true)
    })

    it('stops when the link is still wanted there', async () => {
      let { calendars, key, later, recorded, slots } = await refusing()
      let at = AT.add(ATTEMPT_SETTLES_AFTER)
      let result = await later.confirm({ at, hasMeet: true, key, slotId: slots[0]! })
      assert.deepEqual(result, { reason: 'no-meet', status: 'failed' })
      assert.equal(recorded.length, 1)
      assert.equal(calendars.events.length, 0)
      assert.equal(await rows(key), 0)
    })
  })

  it('answers in flight to a second request sending the same attempt again', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let first = fake.events[0]!.asked.id
    fake.forget(first)

    let later = AT.add(IN_FLIGHT)
    let request = { at: later, calendar: FAKE_CALENDAR, hasMeet: true, key, slotId: slots[0]! }
    let one = await events.begin({ ...request, retaking: first })
    let two = await events.begin({ ...request, retaking: first })
    assert.equal(one.status, 'started')
    assert.equal(two.status, 'in-flight')
  })
})
