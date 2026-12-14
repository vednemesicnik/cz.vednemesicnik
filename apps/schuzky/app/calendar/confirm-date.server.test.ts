import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import {
  ATTEMPT_SETTLES_AFTER,
  type CalendarEventStore,
  createCalendarEventStore,
  IN_FLIGHT,
  newEventId,
} from '../data/calendar-events.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createEventDeleteStore, type EventDeleteStore } from '../data/event-delete.server.ts'
import { createMeetingStore, type MeetingStore } from '../data/meetings.server.ts'
import { createOpenLinkStore } from '../data/open-links.server.ts'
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

async function created(hasOpenLink = false): Promise<{ key: string; slots: number[] }> {
  counter += 1
  let result = await meetings.create({
    areVotesVisible: true,
    at: AT,
    deadline: DEADLINE,
    description: 'Program: rozpočet.',
    durationMinutes: 90,
    hasMeet: true,
    hasOpenLink,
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

async function stored(key: string): Promise<{ deadline: string; state: string }> {
  let found = await opened!.database.exec(
    sql`SELECT state, deadline FROM meetings WHERE key = ${key}`,
  )
  let row = found.rows?.[0]
  return { deadline: String(row?.['deadline']), state: String(row?.['state']) }
}

async function rows(key: string): Promise<number> {
  let found = await opened!.database.exec(
    sql`SELECT COUNT(*) AS n FROM calendar_events WHERE meeting_key = ${key}`,
  )
  return Number(found.rows?.[0]?.['n'])
}

describe('confirming a date', () => {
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

  it('creates the event first, then confirms the meeting and ends voting that day', async () => {
    let { key, slots } = await created()
    let result = await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    assert.deepEqual(result, {
      endsAt: Temporal.PlainDateTime.from('2026-12-10T19:30'),
      startsAt: Temporal.PlainDateTime.from('2026-12-10T18:00'),
      status: 'confirmed',
    })
    assert.deepEqual(await stored(key), { deadline: '2026-12-01', state: 'confirmed' })

    let [entry] = fake.events
    assert.deepEqual(entry?.asked.attendees, [JAKUB, EVA, GUEST])
    assert.equal(entry?.asked.title, 'Schůze výboru')
    assert.equal(entry?.asked.place, 'Klubovna spolku')
    assert.equal(entry?.asked.guestsCanSeeOtherGuests, true)
    assert.ok(entry?.asked.description.startsWith('Program: rozpočet.\n\n'))
    assert.ok(entry?.asked.description.endsWith(`${ORIGIN}/m/${key}`))

    let meeting = (await meetings.find(key, AT))!
    assert.equal(meeting.confirmedEvent?.slotId, slots[0])
    assert.equal(meeting.confirmedEvent?.isMoved, false)
    assert.equal(meeting.confirmedEvent?.meetLink, entry?.stored.meetLink)
  })

  it('keeps a later deadline only when it is already over', async () => {
    let { key, slots } = await created()
    let after = Temporal.Instant.from('2026-12-09T09:00:00Z')
    await confirmation.confirm({ at: after, hasMeet: false, key, slotId: slots[1]! })
    assert.deepEqual(await stored(key), { deadline: '2026-12-07', state: 'confirmed' })
  })

  it('changes nothing when Google refuses or does not answer', async () => {
    let { key, slots } = await created()
    for (let mode of ['refuses', 'unavailable'] as const) {
      fake.setMode(mode)
      let result = await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
      assert.deepEqual(result, {
        reason: mode === 'refuses' ? 'refused' : 'unavailable',
        status: 'failed',
      })
      assert.deepEqual(await stored(key), { deadline: '2026-12-07', state: 'voting' })
      assert.equal(await rows(key), 0)
    }
    assert.equal(fake.events.length, 0)
  })

  it('creates one event when the first answer is lost, and finishes with it', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    assert.deepEqual(
      await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! }),
      { status: 'lost' },
    )
    assert.equal((await stored(key)).state, 'voting')

    /* A second tab while the first still waits calls nothing. */
    let soon = AT.add({ seconds: 10 })
    assert.deepEqual(
      await confirmation.confirm({ at: soon, hasMeet: true, key, slotId: slots[1]! }),
      { status: 'in-flight' },
    )

    fake.setMode('answers')
    let later = AT.add(IN_FLIGHT)
    let result = await confirmation.confirm({ at: later, hasMeet: true, key, slotId: slots[1]! })
    /* The event that exists is the first attempt's date, not the one asked for now. */
    assert.equal(result.status, 'confirmed')
    assert.equal(
      result.status === 'confirmed' ? result.startsAt.toString() : '',
      '2026-12-10T18:00:00',
    )
    assert.equal(fake.events.length, 1)
    assert.equal((await stored(key)).state, 'confirmed')
  })

  it('speaks as a lost answer while the earlier attempt cannot be read', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })

    fake.setMode('unavailable')
    assert.deepEqual(
      await confirmation.confirm({ at: AT.add(IN_FLIGHT), hasMeet: true, key, slotId: slots[1]! }),
      { status: 'lost' },
    )
    assert.equal((await stored(key)).state, 'voting')
    assert.equal(fake.events.length, 1)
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

  it('confirms without the link once the earlier attempt’s is refused, and asks no more', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let first = fake.events[0]!.asked.id
    fake.forget(first)

    let withoutMeet = createFakeCalendar({ accessTo: () => ({ canWrite: true, hasMeet: false }) })
    let recorded: string[] = []
    let later = createDateConfirmation({
      associationCalendar: {
        find: FAKE_PICK.find,
        recordWithoutMeet: async (id) => void recorded.push(id),
      },
      calendar: withoutMeet.calendar,
      eventDeletes,
      events,
      meetings,
      origin: ORIGIN,
    })
    let request = { at: AT.add(IN_FLIGHT), hasMeet: false, key, slotId: slots[1]! }
    assert.equal((await later.confirm(request)).status, 'confirmed')
    assert.deepEqual(recorded, [FAKE_CALENDAR.id])
    assert.equal(withoutMeet.events.length, 1)
    assert.notEqual(withoutMeet.events[0]!.asked.id, first)
    let meeting = (await meetings.find(key, AT.add(IN_FLIGHT)))!
    assert.equal(meeting.confirmedEvent?.slotId, slots[1])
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

  it('answers confirmed when a visit finished the same event while Google answered', async () => {
    let { key, slots } = await created()
    let visited = createDateConfirmation({
      associationCalendar: FAKE_PICK,
      calendar: fake.calendar,
      eventDeletes,
      events,
      meetings,
      origin: ORIGIN,
    })
    /* An invitee opens the meeting between Google making the event and its answer arriving. */
    let slow = createDateConfirmation({
      associationCalendar: FAKE_PICK,
      calendar: {
        async insert(event) {
          let inserted = await fake.calendar.insert(event)
          await visited.resolve(key, AT)
          return inserted
        },
        read: fake.calendar.read,
      },
      eventDeletes,
      events,
      meetings,
      origin: ORIGIN,
    })
    let result = await slow.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    assert.equal(result.status, 'confirmed')
    assert.equal((await stored(key)).state, 'confirmed')
    assert.equal(fake.events.length, 1)
  })

  it('inserts under a new id when the earlier attempt’s event was deleted', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let first = fake.events[0]!.asked.id
    fake.remove(first)

    fake.setMode('answers')
    let result = await confirmation.confirm({
      at: AT.add(IN_FLIGHT),
      hasMeet: false,
      key,
      slotId: slots[1]!,
    })
    assert.equal(result.status, 'confirmed')
    assert.equal(fake.events.length, 2)
    assert.notEqual(fake.events[1]!.asked.id, first)
    assert.equal(fake.events[1]!.asked.hasMeet, false)
    assert.equal(await rows(key), 1)
  })

  it('writes nothing when the meeting stopped waiting for its date before Google answered', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    await opened!.database.exec(sql`UPDATE meetings SET state = 'cancelled' WHERE key = ${key}`)

    assert.equal(await confirmation.resolve(key, AT), false)
    assert.equal((await stored(key)).state, 'cancelled')
    assert.notEqual(await events.pending(key), null)
  })

  it('asks for the event as a save between the request and its attempt left the meeting', async () => {
    let { key, slots } = await created()
    /* The organiser's other tab saves just before the attempt is written. */
    let raced = createDateConfirmation({
      associationCalendar: FAKE_PICK,
      calendar: fake.calendar,
      eventDeletes,
      events: {
        ...events,
        async begin(attempt) {
          await opened!.database.exec(
            sql`UPDATE meetings SET title = 'Porada', duration_minutes = 60 WHERE key = ${key}`,
          )
          return events.begin(attempt)
        },
      },
      meetings,
      origin: ORIGIN,
    })
    await raced.confirm({ at: AT, hasMeet: false, key, slotId: slots[0]! })
    assert.equal(fake.events[0]?.asked.title, 'Porada')
    assert.equal(fake.events[0]?.asked.end.toString(), '2026-12-10T19:00:00')
  })

  it('finishes a pending confirmation when the organiser opens the meeting', async () => {
    let { key, slots } = await created()
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    assert.equal(await confirmation.resolve(key, AT), true)
    assert.equal((await stored(key)).state, 'confirmed')
    assert.equal(await confirmation.resolve(key, AT), false)
  })

  it('refuses a date that has begun, another meeting’s date and a confirmed meeting', async () => {
    let { key, slots } = await created()
    let { slots: others } = await created()
    let begun = Temporal.Instant.from('2026-12-10T17:00:00Z')
    let request = { hasMeet: true, key }
    assert.deepEqual(await confirmation.confirm({ ...request, at: begun, slotId: slots[0]! }), {
      status: 'begun',
    })
    assert.deepEqual(await confirmation.confirm({ ...request, at: AT, slotId: others[0]! }), {
      status: 'unknown-slot',
    })
    await confirmation.confirm({ ...request, at: AT, slotId: slots[1]! })
    assert.deepEqual(await confirmation.confirm({ ...request, at: AT, slotId: slots[0]! }), {
      status: 'not-open',
    })
    assert.equal(fake.events.length, 1)
  })

  it('hides the guests from each other when the meeting had an open link', async () => {
    let { key, slots } = await created(true)
    await createOpenLinkStore(opened!.database).turnOff({
      at: AT,
      meetingKey: key,
      replacing: (await meetings.find(key, AT))!.openLink!.id,
    })
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    assert.equal(fake.events[0]?.asked.guestsCanSeeOtherGuests, false)
  })

  it('takes the new time of an event moved in the calendar', async () => {
    let { key, slots } = await created()
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let meeting = (await meetings.find(key, AT))!
    assert.equal(await confirmation.keepHonest(meeting, AT), 'unchanged')

    fake.move(meeting.confirmedEvent!.eventId, { hours: 1 })
    assert.equal(await confirmation.keepHonest(meeting, AT), 'changed')
    let moved = (await meetings.find(key, AT))!
    assert.equal(moved.confirmedEvent?.startsAt.toString(), '2026-12-10T19:00:00')
    assert.equal(moved.confirmedEvent?.endsAt.toString(), '2026-12-10T20:30:00')
    assert.equal(moved.confirmedEvent?.isMoved, true)

    /* A reader with the old etag writes nothing over the newer read. */
    fake.move(meeting.confirmedEvent!.eventId, { days: 1 })
    await confirmation.keepHonest(meeting, AT)
    assert.equal(
      (await meetings.find(key, AT))!.confirmedEvent?.startsAt.toString(),
      '2026-12-10T19:00:00',
    )
  })

  it('takes the proposed date an event was moved to in the calendar for the chosen one', async () => {
    let { key, slots } = await created()
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let moved = async (by: Temporal.DurationLike) => {
      let meeting = (await meetings.find(key, AT))!
      fake.move(meeting.confirmedEvent!.eventId, by)
      await confirmation.keepHonest(meeting, AT)
      let { isMoved, slotId } = (await meetings.find(key, AT))!.confirmedEvent!
      return { isMoved, slotId }
    }
    assert.deepEqual(await moved({ days: 1 }), { isMoved: false, slotId: slots[1] })
    assert.deepEqual(await moved({ minutes: 15 }), { isMoved: true, slotId: slots[1] })
    assert.deepEqual(await moved({ minutes: -15 }), { isMoved: false, slotId: slots[1] })
    assert.deepEqual(await moved({ days: -1 }), { isMoved: false, slotId: slots[0] })
  })

  it('keeps an event moved when only its times are the same as before, or its length is not', async () => {
    let { key, slots } = await created()
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let id = (await meetings.find(key, AT))!.confirmedEvent!.eventId
    let visit = async () => {
      await confirmation.keepHonest((await meetings.find(key, AT))!, AT)
      let { isMoved, slotId } = (await meetings.find(key, AT))!.confirmedEvent!
      return { isMoved, slotId }
    }
    fake.answer(id)
    assert.deepEqual(await visit(), { isMoved: false, slotId: slots[0] })

    fake.move(id, { hours: 1 })
    assert.deepEqual(await visit(), { isMoved: true, slotId: slots[0] })
    fake.answer(id)
    assert.deepEqual(await visit(), { isMoved: true, slotId: slots[0] })

    /* On the second date, an hour longer than the meeting. */
    let { stored } = fake.events[0]!
    let start = Temporal.PlainDateTime.from('2026-12-11T18:00')
    await fake.calendar.change(
      { calendarId: stored.calendarId, eventId: id },
      { end: start.add({ hours: 2 }), start },
      stored.etag,
    )
    assert.deepEqual(await visit(), { isMoved: true, slotId: slots[0] })
  })

  it('leaves a tombstone for an event deleted in the calendar, until a date is confirmed again', async () => {
    let { key, slots } = await created()
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let meeting = (await meetings.find(key, AT))!
    fake.remove(meeting.confirmedEvent!.eventId)

    assert.equal(await confirmation.keepHonest(meeting, AT), 'changed')
    let back = (await meetings.find(key, AT))!
    assert.equal(back.state, 'pick')
    assert.equal(back.confirmedEvent, null)
    assert.equal(back.deletedEvent?.startsAt.toString(), '2026-12-10T18:00:00')
    /* A second reader finds the work done. */
    assert.equal(await confirmation.keepHonest(meeting, AT), 'unchanged')

    let again = await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[1]! })
    assert.equal(again.status, 'confirmed')
    let confirmed = (await meetings.find(key, AT))!
    assert.equal(confirmed.deletedEvent, null)
    assert.equal(await rows(key), 1)
  })

  it('forgets the deleted event once voting is extended', async () => {
    let { key, slots } = await created()
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let meeting = (await meetings.find(key, AT))!
    fake.remove(meeting.confirmedEvent!.eventId)
    await confirmation.keepHonest(meeting, AT)

    let extended = await meetings.extend({
      at: AT,
      deadline: Temporal.PlainDate.from('2026-12-05'),
      key,
    })
    assert.equal(extended, 'extended')
    assert.equal((await meetings.find(key, AT))!.deletedEvent, null)
  })

  it('takes a move noticed after the stored end, and keeps a date that took place when deleted', async () => {
    let { key, slots } = await created()
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[0]! })
    let meeting = (await meetings.find(key, AT))!
    let id = meeting.confirmedEvent!.eventId
    let over = Temporal.Instant.from('2026-12-10T18:30:00Z')

    /* Postponed by a week before it began, and nobody opened the meeting until after. */
    fake.move(id, { days: 7 })
    assert.equal(await confirmation.keepHonest(meeting, over), 'changed')
    let moved = (await meetings.find(key, over))!
    assert.equal(moved.confirmedEvent?.startsAt.toString(), '2026-12-17T18:00:00')

    let afterward = Temporal.Instant.from('2026-12-17T18:30:00Z')
    fake.remove(id)
    assert.equal(await confirmation.keepHonest(moved, afterward), 'unchanged')
    assert.equal((await stored(key)).state, 'confirmed')
  })

  it('lists the confirmed date in the overview and sorts the archive by it', async () => {
    let { key, slots } = await created()
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: slots[1]! })
    let [summary] = await meetings.current(EVA, AT)
    assert.equal(summary?.confirmed?.startsAt.toString(), '2026-12-11T18:00:00')
    assert.equal(summary?.confirmed?.endsAt.toString(), '2026-12-11T19:30:00')

    /* Both propose the same dates: the later confirmed date comes first, not the newer meeting. */
    let other = await created()
    await confirmation.confirm({ at: AT, hasMeet: true, key: other.key, slotId: other.slots[0]! })
    await opened!.database.exec(sql`UPDATE meetings SET state = 'past'`)
    let { rows: archived } = await meetings.archive(EVA, { page: 1 }, AT)
    assert.deepEqual(
      archived.map((row) => row.key),
      [key, other.key],
    )
  })

  it('chooses event ids Google takes: 32 characters of base32hex', () => {
    for (let index = 0; index < 50; index += 1) {
      assert.match(newEventId(), /^[0-9a-v]{32}$/)
    }
  })
})

describe('settling a confirmation before an edit', () => {
  let key: string
  let first: string

  /* An attempt whose answer was lost, its event in the calendar. */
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
    let meeting = await created()
    key = meeting.key
    fake.setMode('loses')
    await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: meeting.slots[0]! })
    first = fake.events[0]!.asked.id
    fake.setMode('answers')
  })

  after(async () => {
    await opened?.close()
    opened = undefined
  })

  it('is clear with nothing to drop when nothing is pending', async () => {
    let other = await created()
    assert.deepEqual(await confirmation.settle(other.key, AT), { dropping: null, status: 'clear' })
  })

  it('confirms the meeting whose event turned out to exist', async () => {
    assert.deepEqual(await confirmation.settle(key, AT), { status: 'confirmed' })
    assert.equal((await stored(key)).state, 'confirmed')
  })

  it('is clear to drop an attempt whose event was deleted', async () => {
    fake.remove(first)
    assert.deepEqual(await confirmation.settle(key, AT), {
      dropping: { attemptedAt: AT, eventId: first },
      status: 'clear',
    })
    assert.equal(await rows(key), 1)
  })

  it('waits five minutes for an event that is missing, then is clear to drop it', async () => {
    fake.forget(first)
    let knownBy = AT.add(ATTEMPT_SETTLES_AFTER)
    assert.deepEqual(await confirmation.settle(key, knownBy.subtract({ seconds: 1 })), {
      isCalendarAnswering: true,
      status: 'waiting',
    })
    assert.deepEqual(await confirmation.settle(key, knownBy), {
      dropping: { attemptedAt: AT, eventId: first },
      status: 'clear',
    })
  })

  it('waits while the calendar does not answer', async () => {
    fake.setMode('unavailable')
    assert.deepEqual(await confirmation.settle(key, AT.add({ hours: 5 })), {
      isCalendarAnswering: false,
      status: 'waiting',
    })
  })
})
