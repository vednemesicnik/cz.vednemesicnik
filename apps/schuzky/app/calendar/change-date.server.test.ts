import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import {
  type CalendarEventStore,
  createCalendarEventStore,
} from '../data/calendar-events.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createEventDeleteStore, type EventDeleteStore } from '../data/event-delete.server.ts'
import { createMeetingStore, type Meeting, type MeetingStore } from '../data/meetings.server.ts'
import { isCancellationPending } from '../domain/cancellation.ts'
import { guestLinkEnd } from '../domain/guest-link-end.ts'
import type { Calendar, ChangeResult } from './calendar.server.ts'
import { createMeetingCancellation, type MeetingCancellation } from './cancel-meeting.server.ts'
import { createDateChange, type DateChange } from './change-date.server.ts'
import { createDateConfirmation, type DateConfirmation } from './confirm-date.server.ts'
import { createFakeCalendar, FAKE_PICK, type FakeCalendar } from './fake-calendar.server.ts'
import { createMeetingQueue } from './meeting-queue.server.ts'

/* Moving a confirmed meeting to another of its dates: its event first, its date second. */

/* 1 December in Prague; the date confirmed is 10 December, 18:00–19:30. */
const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const FIRST = '2026-12-10T18:00:00'
const SECOND = '2026-12-11T18:00:00'
const THIRD = '2026-12-12T18:00:00'
const JAKUB = 'jakub.novak@vednemesicnik.test'
const GUEST = 'petra.dvorakova@external.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let events: CalendarEventStore
let eventDeletes: EventDeleteStore
let fake: FakeCalendar
let confirmation: DateConfirmation
let cancellation: MeetingCancellation
let dateChange: DateChange
let clock: Temporal.Instant
let key: string
let first: string
let second: string
let third: string

/** The change of a date, with the calendar's answer to it replaced by `change`. */
function dateChangeOver(change: Calendar['change']): DateChange {
  return createDateChange({
    calendar: { change },
    confirmation,
    eventDeletes,
    events,
    meetings,
    now: () => clock,
    queue: createMeetingQueue(),
  })
}

async function found(): Promise<Meeting> {
  let meeting = await meetings.find(key, clock)
  if (meeting === null) throw new Error('no meeting')
  return meeting
}

/** Asks for `slotId` from a dialog drawn when the event started at `seen`. */
function ask(slotId: string, seen = FIRST, through = dateChange) {
  let startsAt = Temporal.PlainDateTime.from(seen)
  return through.change({ from: { endsAt: startsAt.add({ minutes: 90 }), startsAt }, key, slotId })
}

/**
 * Asserts where the event and the meeting stand, and how many changes Google told the guests of;
 * there is never a second event.
 */
async function assertStands(expected: {
  changes: number
  isMoved?: boolean
  slotId: string
  startsAt: string
}): Promise<Meeting> {
  assert.equal(fake.events.length, 1)
  let [entry] = fake.events
  let meeting = await found()
  assert.equal(meeting.state, 'confirmed')
  assert.equal(entry?.changes, expected.changes)
  assert.equal(entry?.stored.start.toString(), expected.startsAt)
  assert.equal(meeting.confirmedEvent?.startsAt.toString(), expected.startsAt)
  assert.equal(
    meeting.confirmedEvent?.endsAt.toString(),
    Temporal.PlainDateTime.from(expected.startsAt).add({ minutes: 90 }).toString(),
  )
  assert.equal(meeting.confirmedEvent?.slotId, expected.slotId)
  assert.equal(meeting.confirmedEvent?.isMoved, expected.isMoved ?? false)
  return meeting
}

let eventId = () => fake.events[0]!.asked.id

beforeEach(async () => {
  await opened?.close()
  opened = openDatabase(':memory:')
  await migrateDatabase(opened.database)
  clock = AT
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
    origin: 'https://schuzky.vednemesicnik.test',
  })
  let shared = {
    calendar: fake.calendar,
    confirmation,
    eventDeletes,
    meetings,
    now: () => clock,
    queue: createMeetingQueue(),
  }
  cancellation = createMeetingCancellation(shared)
  dateChange = createDateChange({ ...shared, events })
  let created = await meetings.create({
    areVotesVisible: true,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: true,
    hasOpenLink: false,
    invitees: [JAKUB, GUEST].map((email) => ({
      email,
      kind: email === GUEST ? ('guest' as const) : ('domain' as const),
      name: null,
      viaGroup: null,
    })),
    organiser: JAKUB,
    place: '',
    slots: [FIRST, SECOND, THIRD].map((start) => Temporal.PlainDateTime.from(start)),
    submissionKey: 'submission-change-date',
    title: 'Schůze výboru',
  })
  if (created.status !== 'created') throw new Error(created.status)
  key = created.key
  ;[first, second, third] = (await found()).slots.map(({ id }) => id) as [string, string, string]
  await confirmation.confirm({ at: AT, hasMeet: true, key, slotId: first })
})

after(async () => {
  await opened?.close()
  opened = undefined
})

describe('moving a confirmed meeting to another date', () => {
  it('moves the same event once, then the meeting', async () => {
    let before = await found()
    assert.deepEqual(await ask(second), { isSent: true, status: 'changed' })

    let meeting = await assertStands({ changes: 1, slotId: second, startsAt: SECOND })
    assert.equal(meeting.confirmedEvent?.eventId, before.confirmedEvent?.eventId)
    assert.equal(meeting.confirmedEvent?.meetLink, before.confirmedEvent?.meetLink)
    assert.equal(meeting.deadline.toString(), before.deadline.toString())
    assert.equal(meeting.slots.length, 3)
  })

  it('changes neither the event nor the meeting when Google refuses or cannot be reached', async () => {
    for (let [mode, reason, isCalendarAnswering] of [
      ['refuses', 'refused', true],
      ['unavailable', 'unavailable', false],
    ] as const) {
      fake.setMode(mode)
      assert.deepEqual(await ask(second), { isCalendarAnswering, reason, status: 'failed' })
      await assertStands({ changes: 0, slotId: first, startsAt: FIRST })
    }
  })

  it('takes the end of the guests’ links with it', async () => {
    let pastFirst = Temporal.Instant.from('2026-12-10T18:30:00Z')
    assert.equal(guestLinkEnd(await found(), pastFirst).status, 'ended')
    await ask(second)
    assert.deepEqual(guestLinkEnd(await found(), pastFirst), {
      endsAt: Temporal.Instant.from('2026-12-11T18:30:00Z'),
      status: 'open',
    })
  })

  it('moves back to the first date as to any other', async () => {
    await ask(second)
    assert.deepEqual(await ask(first, SECOND), { isSent: true, status: 'changed' })
    await assertStands({ changes: 2, slotId: first, startsAt: FIRST })
  })

  it('refuses a date of another meeting and one that has begun, and sends nothing', async () => {
    assert.deepEqual(await ask(newRowId()), { status: 'unknown-slot' })
    await ask(third)
    clock = Temporal.Instant.from('2026-12-11T17:00:00Z')
    assert.deepEqual(await ask(second, THIRD), { status: 'begun' })
    await assertStands({ changes: 1, slotId: third, startsAt: THIRD })
  })

  it('refuses a meeting whose event has ended, and takes one under way', async () => {
    clock = Temporal.Instant.from('2026-12-10T18:30:00Z')
    assert.deepEqual(await ask(second), { status: 'not-open' })
    clock = clock.subtract({ seconds: 1 })
    assert.deepEqual(await ask(second), { isSent: true, status: 'changed' })
  })

  it('refuses a meeting that is not confirmed', async () => {
    await cancellation.cancel(key)
    assert.deepEqual(await ask(second), { status: 'not-open' })
    assert.equal(fake.events[0]?.changes, 0)
  })
})

describe('a change whose answer was lost', () => {
  it('is read back at once when it landed', async () => {
    fake.setMode('loses')
    assert.deepEqual(await ask(second), { isSent: true, status: 'changed' })
    await assertStands({ changes: 1, slotId: second, startsAt: SECOND })
  })

  it('is not known while the event stands where it stood, and can be sent again at once', async () => {
    fake.setMode('drops')
    assert.deepEqual(await ask(second), { isCalendarAnswering: true, status: 'lost' })
    await assertStands({ changes: 0, slotId: first, startsAt: FIRST })

    fake.setMode('answers')
    assert.deepEqual(await ask(second), { isSent: true, status: 'changed' })
    await assertStands({ changes: 1, slotId: second, startsAt: SECOND })
  })

  /** A change that loses its answer and reaches the calendar only once the test says so. */
  function late() {
    let land: () => Promise<ChangeResult> = () => assert.fail('nothing was sent')
    let through = dateChangeOver(async (...sent) => {
      land = () => fake.calendar.change(...sent)
      return { status: 'lost' }
    })
    return { land: () => land(), through }
  }

  it('says when the calendar does not answer the look at the event either', async () => {
    let through = dateChangeOver(async () => {
      fake.setMode('unavailable')
      return { status: 'lost' }
    })
    assert.deepEqual(await ask(second, FIRST, through), {
      isCalendarAnswering: false,
      status: 'lost',
    })
    await assertStands({ changes: 0, slotId: first, startsAt: FIRST })
  })

  it('stays unknown when the next one is refused while the calendar cannot be read', async () => {
    let { land, through } = late()
    await ask(second, FIRST, through)
    await land()
    fake.setMode('unavailable')
    let refused = dateChangeOver(async () => ({ reason: 'refused', status: 'failed' }))
    assert.deepEqual(await ask(second, FIRST, refused), {
      isCalendarAnswering: false,
      reason: 'refused',
      status: 'failed',
    })
  })

  it('lands at the next visit as the chosen date, when it landed after all', async () => {
    let { land, through } = late()
    assert.deepEqual(await ask(second, FIRST, through), {
      isCalendarAnswering: true,
      status: 'lost',
    })
    await land()
    assert.equal(await confirmation.keepHonest(await found(), clock), 'changed')
    await assertStands({ changes: 1, slotId: second, startsAt: SECOND })
  })

  it('cannot land over a later change', async () => {
    let { land, through } = late()
    await ask(second, FIRST, through)
    assert.deepEqual(await ask(third), { isSent: true, status: 'changed' })
    assert.deepEqual(await land(), { status: 'conflict' })
    await assertStands({ changes: 1, slotId: third, startsAt: THIRD })
  })

  it('shows the date it landed on before another one is sent', async () => {
    let { land, through } = late()
    await ask(second, FIRST, through)
    await land()
    assert.deepEqual(await ask(third), { status: 'elsewhere' })
    await assertStands({ changes: 1, slotId: second, startsAt: SECOND })
  })

  it('is settled by the next sending of the same date', async () => {
    let { land, through } = late()
    await ask(second, FIRST, through)
    await land()
    assert.deepEqual(await ask(second), { isSent: false, status: 'changed' })
    await assertStands({ changes: 1, slotId: second, startsAt: SECOND })
  })
})

describe('an event changed in the calendar meanwhile', () => {
  it('moves over an answer to the invitation that came after the read', async () => {
    let answered = false
    let raced = dateChangeOver((...sent) => {
      if (!answered) fake.answer(eventId())
      answered = true
      return fake.calendar.change(...sent)
    })
    assert.deepEqual(await ask(second, FIRST, raced), { isSent: true, status: 'changed' })
    await assertStands({ changes: 1, slotId: second, startsAt: SECOND })
  })

  it('gives up after three answers in a row, with nothing changed', async () => {
    let raced = dateChangeOver((...sent) => {
      fake.answer(eventId())
      return fake.calendar.change(...sent)
    })
    assert.deepEqual(await ask(second, FIRST, raced), {
      isCalendarAnswering: true,
      reason: 'refused',
      status: 'failed',
    })
    await assertStands({ changes: 0, slotId: first, startsAt: FIRST })
  })

  it('says so when the calendar stopped answering before the last of them', async () => {
    let sent = 0
    let raced = dateChangeOver(async () => {
      sent += 1
      if (sent === 2) fake.setMode('unavailable')
      return { status: 'conflict' }
    })
    assert.deepEqual(await ask(second, FIRST, raced), {
      isCalendarAnswering: false,
      reason: 'refused',
      status: 'failed',
    })
    assert.equal(sent, 3)
    await assertStands({ changes: 0, slotId: first, startsAt: FIRST })
  })

  it('sends nothing over a move by hand the organiser has not seen', async () => {
    fake.move(eventId(), { hours: 1 })
    assert.deepEqual(await ask(second), { status: 'elsewhere' })
    let moved = { isMoved: true, slotId: first, startsAt: '2026-12-10T19:00:00' }
    await assertStands({ changes: 0, ...moved })

    assert.deepEqual(await ask(first, moved.startsAt), { isSent: true, status: 'changed' })
    await assertStands({ changes: 1, slotId: first, startsAt: FIRST })
  })

  it('sends nothing when the form does not say what the organiser saw', async () => {
    let asked = await dateChange.change({ from: null, key, slotId: second })
    assert.deepEqual(asked, { status: 'elsewhere' })
    await assertStands({ changes: 0, slotId: first, startsAt: FIRST })
  })

  it('leaves the meeting waiting for its date when the event was deleted', async () => {
    let raced = dateChangeOver((...sent) => {
      fake.remove(eventId())
      return fake.calendar.change(...sent)
    })
    assert.deepEqual(await ask(second, FIRST, raced), { status: 'not-open' })
    assert.equal((await found()).state, 'pick')
    assert.equal(fake.events[0]?.changes, 0)
  })
})

describe('a change of the date and a cancellation', () => {
  it('does not move an event whose delete waits for its answer', async () => {
    fake.setMode('drops')
    await cancellation.cancel(key)
    fake.setMode('answers')
    assert.deepEqual(await ask(second), { isCalendarAnswering: true, status: 'cancelling' })
    fake.setMode('unavailable')
    assert.deepEqual(await ask(second), { isCalendarAnswering: false, status: 'cancelling' })
    let meeting = await assertStands({ changes: 0, slotId: first, startsAt: FIRST })
    assert.equal(isCancellationPending(meeting), true)
  })

  it('forgets a cancellation that failed once the date has changed, and not before', async () => {
    fake.setMode('drops')
    await cancellation.cancel(key)
    clock = AT.add({ minutes: 6 })
    fake.setMode('refuses')
    await ask(second)
    assert.notEqual((await found()).confirmedEvent?.cancelAttempt?.failedAt, undefined)

    fake.setMode('answers')
    assert.deepEqual(await ask(second), { isSent: true, status: 'changed' })
    assert.equal((await found()).confirmedEvent?.cancelAttempt, null)
  })

  it('finishes a cancellation that landed instead of moving the event', async () => {
    fake.setMode('loses')
    await cancellation.cancel(key)
    fake.setMode('answers')
    assert.deepEqual(await ask(second), { status: 'not-open' })
    assert.equal((await found()).state, 'cancelled')
  })

  it('lets the meeting be cancelled after a change without an answer', async () => {
    fake.setMode('drops')
    await ask(second)
    fake.setMode('answers')
    assert.equal((await cancellation.cancel(key)).status, 'cancelled')
    assert.equal(fake.events[0]?.isDeleted, true)
  })

  it('waits for the other when both are sent at once', async () => {
    let both = await Promise.all([ask(second), cancellation.cancel(key)])
    assert.deepEqual(
      both.map(({ status }) => status),
      ['changed', 'cancelled'],
    )
    assert.equal((await found()).deletedEvent?.startsAt.toString(), SECOND)
  })
})

describe('changing the date from two tabs', () => {
  it('moves the event once when both ask for the same date', async () => {
    let both = await Promise.all([ask(second), ask(second)])
    assert.deepEqual(both, [
      { isSent: true, status: 'changed' },
      { isSent: false, status: 'changed' },
    ])
    await assertStands({ changes: 1, slotId: second, startsAt: SECOND })
  })

  it('shows the second tab the first one’s date before it sends another', async () => {
    let both = await Promise.all([ask(second), ask(third)])
    assert.deepEqual(both, [{ isSent: true, status: 'changed' }, { status: 'elsewhere' }])
    await assertStands({ changes: 1, slotId: second, startsAt: SECOND })
  })
})
