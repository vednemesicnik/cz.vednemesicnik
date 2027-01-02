import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { ATTEMPT_SETTLES_AFTER, createCalendarEventStore } from '../data/calendar-events.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import {
  type CancelAttempt,
  createEventDeleteStore,
  type EventDeleteStore,
} from '../data/event-delete.server.ts'
import { createGuestNoticeStore } from '../data/guest-notices.server.ts'
import { createMeetingStore, type Meeting, type MeetingStore } from '../data/meetings.server.ts'
import { calendarEvents, meetings as meetingsTable, notices } from '../data/schema.generated.ts'
import { isCancellationPending } from '../domain/cancellation.ts'
import type { Calendar, DeleteResult } from './calendar.server.ts'
import { createMeetingCancellation, type MeetingCancellation } from './cancel-meeting.server.ts'
import { createDateConfirmation, type DateConfirmation } from './confirm-date.server.ts'
import { createFakeCalendar, FAKE_PICK, type FakeCalendar } from './fake-calendar.server.ts'
import { createMeetingQueue } from './meeting-queue.server.ts'

/* Cancelling a confirmed meeting (`14q`–`14s`): its event first, its state second. */

/* 1 December in Prague; the date confirmed is 10 December, 18:00–19:30. */
const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const AFTER_THE_END = Temporal.Instant.from('2026-12-10T18:30:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const GUEST = 'petra.dvorakova@external.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let eventDeletes: EventDeleteStore
let fake: FakeCalendar
let confirmation: DateConfirmation
let cancellation: MeetingCancellation
let clock: Temporal.Instant
let key: string

/**
 * The cancellation over the fake calendar, its delete answered by `remove` instead where given.
 * Each stands for a process of its own: one process sends a meeting's deletes one after another.
 */
function cancellationOver(remove: Calendar['delete'] = fake.calendar.delete): MeetingCancellation {
  return createMeetingCancellation({
    calendar: { delete: remove },
    confirmation,
    eventDeletes,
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

/** What a visit to the meeting reads in the calendar. */
async function visit(meeting?: Meeting) {
  return confirmation.keepHonest(meeting ?? (await found()), clock)
}

/** How many cancellation e-mails were written. */
async function emails(): Promise<number> {
  return opened!.database.count(notices, { where: { kind: 'cancellation', meeting_key: key } })
}

/** Asserts that the meeting is confirmed, its event in the calendar and nobody told anything. */
async function assertStands(): Promise<Meeting> {
  let meeting = await found()
  assert.equal(meeting.state, 'confirmed')
  assert.equal(fake.events[0]!.isDeleted, false)
  assert.equal(await emails(), 0)
  return meeting
}

/** Asserts the last attempt to delete the event. */
function assertAttempt(meeting: Meeting, expected: CancelAttempt): void {
  assert.deepEqual(meeting.confirmedEvent?.cancelAttempt, expected)
}

const BY_CALENDAR = { cancellations: [], status: 'cancelled', toldBy: 'calendar' }

/** A new database and calendar, with the meeting confirmed. */
async function restart(): Promise<void> {
  await opened?.close()
  opened = openDatabase(':memory:')
  await migrateDatabase(opened.database)
  clock = AT
  meetings = createMeetingStore(opened.database)
  eventDeletes = createEventDeleteStore(opened.database)
  fake = createFakeCalendar()
  confirmation = createDateConfirmation({
    associationCalendar: FAKE_PICK,
    calendar: fake.calendar,
    eventDeletes,
    events: createCalendarEventStore(opened.database),
    meetings,
    origin: 'https://schuzky.vednemesicnik.test',
  })
  cancellation = cancellationOver()
  let created = await meetings.create({
    areVotesVisible: true,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: false,
    invitees: [JAKUB, EVA, GUEST].map((email) => ({
      email,
      kind: email === GUEST ? ('guest' as const) : ('domain' as const),
      name: null,
      viaGroup: null,
    })),
    organiser: JAKUB,
    place: '',
    slots: [
      Temporal.PlainDateTime.from('2026-12-10T18:00'),
      Temporal.PlainDateTime.from('2026-12-11T18:00'),
    ],
    submissionKey: 'submission-cancel-confirmed',
    title: 'Schůze výboru',
  })
  if (created.status !== 'created') throw new Error(created.status)
  key = created.key
  let slotId = (await found()).slots[0]!.id
  await confirmation.confirm({ at: AT, hasMeet: false, key, slotId })
}

beforeEach(restart)

after(async () => {
  await opened?.close()
  opened = undefined
})

describe('cancelling a confirmed meeting', () => {
  it('deletes the event, then cancels the meeting, and leaves telling people to Google', async () => {
    let sentAt = clock
    assert.deepEqual(await cancellation.cancel(key), BY_CALENDAR)

    let meeting = await found()
    assert.equal(fake.events[0]!.isDeleted, true)
    assert.equal(fake.events[0]!.isDeleteTold, true)
    assert.equal(meeting.state, 'cancelled')
    assert.equal(meeting.cancelledAt?.toString(), sentAt.toString())
    assert.equal(meeting.deletedEvent?.startsAt.toString(), '2026-12-10T18:00:00')
    assert.equal(await emails(), 0)
  })

  it('changes nothing when Google refuses or does not answer', async () => {
    for (let [mode, reason] of [
      ['refuses', 'refused'],
      ['unavailable', 'unavailable'],
    ] as const) {
      fake.setMode(mode)
      assert.deepEqual(await cancellation.cancel(key), { reason, status: 'failed' })
      assert.equal((await assertStands()).confirmedEvent?.cancelAttempt, null)
    }
  })

  it('tells people itself when somebody deleted the event in the calendar before', async () => {
    fake.remove(fake.events[0]!.asked.id)
    let result = await cancellation.cancel(key)
    if (result.status !== 'cancelled') throw new Error(result.status)
    assert.equal(result.toldBy, 'app')
    assert.deepEqual(
      result.cancellations.map(({ email }) => email),
      [EVA, GUEST],
    )
    assert.equal((await found()).state, 'cancelled')
  })

  it('tells people itself when the event went between its reading and its delete', async () => {
    let raced = cancellationOver(async (reference, options) => {
      fake.remove(reference.eventId)
      return fake.calendar.delete(reference, options)
    })
    let result = await raced.cancel(key)
    assert.equal(result.status === 'cancelled' && result.toldBy, 'app')
    assert.equal(await emails(), 2)
  })

  it('tells people itself even if a visit saw that the event is gone first', async () => {
    let raced = cancellationOver(async (reference, options) => {
      fake.remove(reference.eventId)
      assert.equal(await visit(), 'cancelled')
      return fake.calendar.delete(reference, options)
    })
    let result = await raced.cancel(key)
    assert.equal(result.status === 'cancelled' && result.toldBy, 'app')
    assert.equal(await emails(), 2)
  })

  it('leaves out a guest who has the e-mail from a visit that was first', async () => {
    let raced = cancellationOver(async (reference, options) => {
      fake.remove(reference.eventId)
      await visit()
      let told = await createGuestNoticeStore(opened!.database).claim({ at: clock, key })
      assert.deepEqual(
        told.map(({ email }) => email),
        [GUEST],
      )
      return fake.calendar.delete(reference, options)
    })
    let result = await raced.cancel(key)
    assert.ok(result.status === 'cancelled')
    assert.deepEqual(
      result.cancellations.map(({ email }) => email),
      [EVA],
    )
  })

  it('cancels nothing once the event has ended, and sends no delete', async () => {
    clock = AFTER_THE_END
    let untouched = cancellationOver(() => assert.fail('asked for a delete'))
    assert.deepEqual(await untouched.cancel(key), { status: 'not-open' })
    await assertStands()
  })

  it('cancels a meeting whose event moved past its stored end unnoticed', async () => {
    fake.move(fake.events[0]!.asked.id, { days: 7 })
    clock = AFTER_THE_END
    assert.deepEqual(await cancellation.cancel(key), BY_CALENDAR)
    assert.equal((await found()).deletedEvent?.startsAt.toString(), '2026-12-17T18:00:00')
  })

  it('deletes nothing when the event moved so that it has ended unnoticed', async () => {
    fake.move(fake.events[0]!.asked.id, { days: -10 })
    assert.deepEqual(await cancellation.cancel(key), { status: 'not-open' })
    await assertStands()
  })

  it('begins no delete of an event that has ended', async () => {
    let { eventId } = (await found()).confirmedEvent!
    assert.equal(await eventDeletes.begin({ at: AFTER_THE_END, eventId, key }), null)
    assert.equal((await found()).confirmedEvent?.cancelAttempt, null)
  })

  it('says the meeting is cancelled when a visit saw so before its answer was lost', async () => {
    let raced = cancellationOver(async (reference, options) => {
      await fake.calendar.delete(reference, options)
      assert.equal(await visit(), 'cancelled')
      return { status: 'lost' }
    })
    assert.deepEqual(await raced.cancel(key), BY_CALENDAR)
    assert.equal(await emails(), 0)
  })

  it('tells people itself when its delete failed and the event went by hand meanwhile', async () => {
    for (let reason of ['refused', 'unavailable'] as const) {
      let raced = cancellationOver(async (reference) => {
        fake.remove(reference.eventId)
        assert.equal(await visit(), 'cancelled')
        return { reason, status: 'failed' }
      })
      let result = await raced.cancel(key)
      assert.equal(result.status === 'cancelled' && result.toldBy, 'app')
      assert.equal(await emails(), 2)
      await restart()
    }
  })

  it('cancels a meeting whose pending confirmation made its event as a confirmed one', async () => {
    let { database } = opened!
    await database.update(meetingsTable, { key }, { state: 'voting' })
    await database.updateMany(
      calendarEvents,
      { status: 'pending' },
      { where: { meeting_key: key } },
    )
    assert.deepEqual(await cancellation.cancel(key), BY_CALENDAR)
    assert.equal(fake.events[0]!.isDeleted, true)
    assert.equal((await found()).state, 'cancelled')
    assert.equal(await emails(), 0)
  })
})

describe('a delete whose answer was lost', () => {
  it('leaves the meeting confirmed and its cancellation pending', async () => {
    fake.setMode('drops')
    assert.deepEqual(await cancellation.cancel(key), { status: 'lost' })
    let meeting = await assertStands()
    assert.equal(isCancellationPending(meeting), true)
    assertAttempt(meeting, { failedAt: null, sentAt: AT })
  })

  it('ends as cancelled at the next visit once the event reads deleted', async () => {
    fake.setMode('loses')
    await cancellation.cancel(key)
    assert.equal((await found()).state, 'confirmed')

    clock = AT.add({ minutes: 1 })
    assert.equal(await visit(), 'cancelled')
    let meeting = await found()
    assert.equal(meeting.state, 'cancelled')
    assert.equal(meeting.cancelledAt?.toString(), AT.toString())
    assert.equal(await emails(), 0)
  })

  it('ends as cancelled after the stored end of the event too', async () => {
    fake.setMode('loses')
    await cancellation.cancel(key)
    clock = AFTER_THE_END
    assert.equal(await visit(), 'cancelled')
    assert.equal((await found()).state, 'cancelled')
  })

  it('ends as cancelled for a visit that read the meeting before the delete', async () => {
    let early = await found()
    fake.setMode('loses')
    await cancellation.cancel(key)

    /* It knows of no attempt, so it takes the event for deleted by hand. */
    assert.equal(await visit(early), 'unchanged')
    assert.equal((await found()).state, 'confirmed')
    assert.equal(await visit(), 'cancelled')
  })

  it('has failed once the event is there 5 minutes later, and not before', async () => {
    fake.setMode('drops')
    await cancellation.cancel(key)

    clock = AT.add({ minutes: 4 })
    assert.equal(await visit(), 'unchanged')
    assert.equal(isCancellationPending(await found()), true)

    clock = AT.add({ minutes: 6 })
    assert.equal(await visit(), 'changed')
    let meeting = await assertStands()
    assert.equal(isCancellationPending(meeting), false)
    assertAttempt(meeting, { failedAt: clock, sentAt: AT })
  })

  it('has failed for an event that moved meanwhile, whose new time is taken', async () => {
    fake.setMode('drops')
    await cancellation.cancel(key)
    fake.move(fake.events[0]!.asked.id, { hours: 1 })
    clock = AT.add(ATTEMPT_SETTLES_AFTER)
    assert.equal(await visit(), 'changed')
    let { confirmedEvent } = await assertStands()
    assert.equal(confirmedEvent?.startsAt.toString(), '2026-12-10T19:00:00')
    assert.notEqual(confirmedEvent?.cancelAttempt?.failedAt, null)
  })

  it('stays unknown while the calendar does not answer', async () => {
    fake.setMode('drops')
    await cancellation.cancel(key)
    fake.setMode('unavailable')
    clock = AT.add({ hours: 1 })
    assert.equal(await visit(), 'silent')
    assert.equal(isCancellationPending(await found()), true)

    /* The next attempt is refused, and the earlier one may still have deleted the event. */
    assert.deepEqual(await cancellation.cancel(key), { status: 'lost' })
    assertAttempt(await found(), { failedAt: null, sentAt: AT })
  })

  it('is cancelled by the next attempt, which finds the event gone, with no e-mail', async () => {
    fake.setMode('loses')
    await cancellation.cancel(key)
    fake.setMode('answers')
    clock = AT.add({ minutes: 1 })
    assert.deepEqual(await cancellation.cancel(key), BY_CALENDAR)
    assert.equal(await emails(), 0)
  })

  describe('and which then failed', () => {
    beforeEach(async () => {
      fake.setMode('drops')
      await cancellation.cancel(key)
      clock = AT.add({ minutes: 6 })
      await visit()
    })

    it('can be sent again', async () => {
      fake.setMode('answers')
      assert.deepEqual(await cancellation.cancel(key), BY_CALENDAR)
      assert.equal((await found()).cancelledAt?.toString(), clock.toString())
    })

    it('is pending again once its next sending lost its answer too', async () => {
      fake.setMode('loses')
      assert.deepEqual(await cancellation.cancel(key), { status: 'lost' })
      assert.equal(isCancellationPending(await found()), true)
      assert.equal(await visit(), 'cancelled')
      assert.equal((await found()).state, 'cancelled')
    })

    it('stays failed when its next sending is refused', async () => {
      let failedAt = clock
      fake.setMode('refuses')
      clock = AT.add({ minutes: 7 })
      assert.deepEqual(await cancellation.cancel(key), { reason: 'refused', status: 'failed' })
      assertAttempt(await assertStands(), { failedAt, sentAt: AT })
    })

    it('keeps when it failed, whoever asks to mark it later', async () => {
      let failedAt = clock
      let { eventId } = (await found()).confirmedEvent!
      await eventDeletes.markFailed({ at: AT.add({ hours: 1 }), eventId, key, sentAt: AT })
      assertAttempt(await found(), { failedAt, sentAt: AT })
    })
  })

  it('is not failed nor finished by a visit that knows only an earlier sending', async () => {
    fake.setMode('drops')
    await cancellation.cancel(key)
    let early = await found()
    clock = AT.add({ minutes: 4 })
    await cancellation.cancel(key)
    let sentAt = clock

    clock = AT.add({ minutes: 6 })
    await visit(early)
    assertAttempt(await found(), { failedAt: null, sentAt })
    fake.remove(fake.events[0]!.asked.id)
    assert.equal(await visit(early), 'changed')
    assert.equal((await found()).state, 'confirmed')
    assert.equal(await visit(), 'cancelled')
  })

  it('is not finished by a visit that knows it as pending once it has failed', async () => {
    fake.setMode('drops')
    await cancellation.cancel(key)
    let early = await found()
    clock = AT.add({ minutes: 6 })
    await visit()
    fake.remove(fake.events[0]!.asked.id)
    await visit(early)
    assert.equal((await found()).state, 'confirmed')
    assert.equal(await visit(), 'changed')
    assert.equal((await found()).state, 'pick')
  })

  it('is told apart from another sent in the same millisecond', async () => {
    let { eventId } = (await found()).confirmedEvent!
    let at = AT.add({ microseconds: 500 })
    await eventDeletes.begin({ at, eventId, key })
    let second = await eventDeletes.begin({ at, eventId, key })
    assert.equal(second?.sentAt.toString(), AT.add({ milliseconds: 1 }).toString())
  })
})

describe('cancelling from two tabs', () => {
  it('sends the second delete only once the first one is answered', async () => {
    fake.setMode('refuses')
    let inFlight = 0
    let slow = cancellationOver(async (reference, options) => {
      inFlight += 1
      assert.equal(inFlight, 1)
      await new Promise((resolve) => setTimeout(resolve, 5))
      inFlight -= 1
      return fake.calendar.delete(reference, options)
    })
    let refused = { reason: 'refused', status: 'failed' }
    assert.deepEqual(await Promise.all([slow.cancel(key), slow.cancel(key)]), [refused, refused])
    assert.equal((await assertStands()).confirmedEvent?.cancelAttempt, null)
  })

  it('cancels once, and tells the second tab so', async () => {
    let results = await Promise.all([cancellation.cancel(key), cancellation.cancel(key)])
    assert.deepEqual(results, [BY_CALENDAR, { status: 'not-open' }])
    assert.equal(await emails(), 0)
  })

  it('writes to nobody twice when the event was deleted by hand', async () => {
    fake.remove(fake.events[0]!.asked.id)
    let results = await Promise.all([cancellation.cancel(key), cancellation.cancel(key)])
    assert.deepEqual(results.map(({ status }) => status).sort(), ['cancelled', 'not-open'])
    assert.equal(await emails(), 2)
  })

  it('tells people once when the event goes by hand while the first delete is sent', async () => {
    let raced = cancellationOver(async (reference, options) => {
      fake.remove(reference.eventId)
      return fake.calendar.delete(reference, options)
    })
    let results = await Promise.all([raced.cancel(key), raced.cancel(key)])
    assert.deepEqual(
      results.map(({ status }) => status),
      ['cancelled', 'not-open'],
    )
    assert.equal(await emails(), 2)
  })

  it('goes on after a first attempt that threw', async () => {
    let calls = 0
    let failing = cancellationOver(async (reference, options) => {
      calls += 1
      if (calls === 1) throw new Error('the adapter broke')
      return fake.calendar.delete(reference, options)
    })
    let [first, second] = await Promise.allSettled([failing.cancel(key), failing.cancel(key)])
    assert.equal(first.status, 'rejected')
    assert.deepEqual(second.status === 'fulfilled' && second.value, BY_CALENDAR)
  })
})

describe('a delete still on its way from a process that has ended', () => {
  /** Two deletes sent one right after the other, answered when the test says so. */
  async function bothSent() {
    let waiting: { answer: () => Promise<void>; result: Promise<DeleteResult> }[] = []
    let hold: Calendar['delete'] = (reference, options) => {
      let { promise, resolve } = Promise.withResolvers<DeleteResult>()
      waiting.push({
        async answer() {
          resolve(await fake.calendar.delete(reference, options))
        },
        result: promise,
      })
      return promise
    }
    let sent = async (count: number) => {
      while (waiting.length < count) await new Promise((resolve) => setTimeout(resolve, 1))
    }
    let first = cancellationOver(hold).cancel(key)
    await sent(1)
    let second = cancellationOver(hold).cancel(key)
    await sent(2)
    return { answer: (index: 0 | 1) => waiting[index]!.answer(), first, second }
  }

  for (let [name, order] of [
    ['the first', [0, 1]],
    ['the second', [1, 0]],
  ] as const) {
    it(`cancels once and writes to nobody when ${name} delete arrives first`, async () => {
      let { answer, first, second } = await bothSent()
      for (let index of order) await answer(index)
      assert.deepEqual(await Promise.all([first, second]), [BY_CALENDAR, BY_CALENDAR])
      assert.equal((await found()).state, 'cancelled')
      assert.equal(fake.events[0]!.isDeleted, true)
      assert.equal(await emails(), 0)
    })
  }

  it('leaves the later attempt as it stands when the earlier one is refused', async () => {
    let refuse: (() => void) | undefined
    let refused = cancellationOver(
      () =>
        new Promise((resolve) => {
          refuse = () => resolve({ reason: 'refused', status: 'failed' })
        }),
    )
    let first = refused.cancel(key)
    while (refuse === undefined) await new Promise((resolve) => setTimeout(resolve, 1))
    fake.setMode('loses')
    assert.deepEqual(await cancellation.cancel(key), { status: 'lost' })
    refuse()
    await first
    assert.equal(await visit(), 'cancelled')
    assert.equal((await found()).state, 'cancelled')
  })
})
