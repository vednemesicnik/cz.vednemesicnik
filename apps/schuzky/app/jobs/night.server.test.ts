import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { createMeetingCancellation } from '../calendar/cancel-meeting.server.ts'
import { createDateConfirmation, type DateConfirmation } from '../calendar/confirm-date.server.ts'
import {
  createFakeCalendar,
  FAKE_PICK,
  type FakeCalendar,
} from '../calendar/fake-calendar.server.ts'
import { createMeetingQueue, type MeetingQueue } from '../calendar/meeting-queue.server.ts'
import { createCalendarEventStore } from '../data/calendar-events.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createEventDeleteStore } from '../data/event-delete.server.ts'
import { createMeetingStore, type MeetingStore } from '../data/meetings.server.ts'
import {
  calendarEvents,
  guestLinks,
  invitees,
  meetings as meetingsTable,
  type MeetingsRow,
  notices as noticesTable,
  openLinks,
  pendingVotes,
  type PendingVotesRow,
  invitedPeople,
  slots,
} from '../data/schema.generated.ts'
import { stamp } from '../domain/time.ts'
import { createFakeNotices, type FakeNotices } from '../mail/fake-notices.server.ts'
import { createGuestNews } from '../mail/guest-news.server.ts'
import { createJobWork, type JobWork } from './job-work.server.ts'

const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'
const ORIGIN = 'https://schuzky.vednemesicnik.test'

/* Voting runs from 1 to 7 December; the dates are on 10 and 11 December, 18:00–19:30. */
const CREATED = Temporal.Instant.from('2026-12-01T09:00:00Z')

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let notices: FakeNotices
let fake: FakeCalendar
/** Whether the association's calendar is shared with the app's account. */
let isCalendarShared: boolean
let confirmation: DateConfirmation
let queue: MeetingQueue
let work: JobWork
let key: string

/** A moment on the Prague clock. */
function on(time: string): Temporal.Instant {
  return Temporal.PlainDateTime.from(time).toZonedDateTime('Europe/Prague').toInstant()
}

async function run(job: 'closing' | 'event-check' | 'reminders' | 'retention', time: string) {
  return (await work[job](on(time)))?.error ?? null
}

async function created(title = 'Schůze výboru'): Promise<string> {
  let result = await meetings.create({
    areVotesVisible: true,
    at: CREATED,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: true,
    invitees: [JAKUB, EVA, GUEST].map((email) => ({
      email,
      kind: email === GUEST ? ('guest' as const) : ('domain' as const),
      name: null,
      viaGroup: null,
    })),
    organiser: JAKUB,
    place: '',
    slots: ['2026-12-10T18:00', '2026-12-11T18:00'].map((start) =>
      Temporal.PlainDateTime.from(start),
    ),
    submissionKey: `submission-${title}`,
    title,
  })
  if (result.status !== 'created') throw new Error(result.status)
  return result.key
}

/** Confirms the first date, 10 December 18:00–19:30, on 8 December. */
async function confirm(meeting = key): Promise<string> {
  let at = on('2026-12-08T09:00')
  let slotId = (await meetings.find(meeting, at))!.slots[0]!.id
  await confirmation.confirm({ at, hasMeet: false, key: meeting, slotId })
  return fake.events.at(-1)?.asked.id ?? ''
}

async function stateOf(meeting = key): Promise<MeetingsRow['state'] | undefined> {
  return (await opened!.database.find(meetingsTable, { key: meeting }))?.state
}

beforeEach(async () => {
  await opened?.close()
  opened = openDatabase(':memory:')
  await migrateDatabase(opened.database)
  let { database } = opened
  meetings = createMeetingStore(database)
  notices = createFakeNotices()
  isCalendarShared = true
  fake = createFakeCalendar({
    accessTo: () => (isCalendarShared ? { canWrite: true, hasMeet: true } : null),
  })
  queue = createMeetingQueue()
  confirmation = createDateConfirmation({
    associationCalendar: FAKE_PICK,
    calendar: fake.calendar,
    eventDeletes: createEventDeleteStore(database),
    events: createCalendarEventStore(database),
    meetings,
    origin: ORIGIN,
  })
  work = createJobWork({
    associationCalendar: FAKE_PICK,
    calendar: fake.calendar,
    database,
    domain: 'vednemesicnik.test',
    guestNews: createGuestNews({
      database,
      origin: ORIGIN,
      reportError: () => {},
      sendNotice: notices.send,
    }),
    meetingQueue: queue,
    origin: ORIGIN,
    reportError: () => {},
    sendNotice: notices.send,
  })
  key = await created()
})

after(async () => {
  await opened?.close()
  opened = undefined
})

describe('checking the events', () => {
  it('takes a moved event and one deleted in the calendar', async () => {
    let moved = await confirm()
    let other = await created('Redakční rada')
    let deleted = await confirm(other)
    fake.move(moved, { hours: 1 })
    fake.remove(deleted)
    assert.equal(await run('event-check', '2026-12-09T02:00'), null)
    let meeting = await meetings.find(key, on('2026-12-09T02:00'))
    assert.equal(meeting?.confirmedEvent?.isMoved, true)
    assert.equal(await stateOf(other), 'pick')
    /* The guest of each hears of both changes of theirs at once. */
    assert.deepEqual(
      notices.outbox.map((notice) => [notice.kind, notice.to, notice.meeting.key]),
      [
        ['date-confirmed', GUEST, key],
        ['date-dropped', GUEST, other],
      ],
    )
  })

  it('finishes a confirmation that lost its answer', async () => {
    fake.setMode('loses')
    await confirm()
    assert.equal(await stateOf(), 'voting')
    fake.setMode('answers')
    assert.equal(await run('event-check', '2026-12-09T02:00'), null)
    assert.equal(await stateOf(), 'confirmed')
    assert.deepEqual(
      notices.outbox.map(({ kind, to }) => [kind, to]),
      [['date-confirmed', GUEST]],
    )
  })

  it('does not fail over an e-mail that did not leave', async () => {
    await confirm()
    notices.setMode('fails')
    assert.equal(await run('event-check', '2026-12-09T02:00'), null)
  })

  it('fails when the calendar does not answer, for either kind', async () => {
    await confirm()
    let other = await created('Redakční rada')
    fake.setMode('loses')
    await confirm(other)
    fake.setMode('unavailable')
    assert.equal(await run('event-check', '2026-12-09T02:00'), 'Events not checked: 2')
    assert.equal(await stateOf(), 'confirmed')
  })
})

describe('closing a meeting that took place', () => {
  it('tells the guests what waits, of a date moved past the stored end too', async () => {
    await confirm()
    fake.move(fake.events[0]!.asked.id, { days: 2 })
    assert.equal(await run('closing', '2026-12-11T02:30'), null)
    assert.equal(await stateOf(), 'confirmed')
    assert.deepEqual(
      notices.outbox.map(({ kind, to }) => [kind, to]),
      [['date-confirmed', GUEST]],
    )
  })

  it('moves it to the archive only after its end, and a second run changes nothing', async () => {
    await confirm()
    assert.equal(await run('closing', '2026-12-10T19:29'), null)
    assert.equal(await stateOf(), 'confirmed')
    assert.equal(await run('closing', '2026-12-11T02:30'), null)
    assert.equal(await stateOf(), 'past')
    assert.equal(await run('closing', '2026-12-11T02:31'), null)
    assert.equal(await stateOf(), 'past')
  })

  it('leaves open one whose event was moved to a later day', async () => {
    fake.move(await confirm(), { hours: 48 })
    assert.equal(await run('closing', '2026-12-11T02:30'), null)
    assert.equal(await stateOf(), 'confirmed')
    assert.equal(await run('closing', '2026-12-13T02:30'), null)
    assert.equal(await stateOf(), 'past')
  })

  it('closes nothing while the calendar is silent, and says so', async () => {
    await confirm()
    fake.setMode('unavailable')
    assert.equal(await run('closing', '2026-12-11T02:30'), 'Meetings not closed: 1')
    assert.equal(await stateOf(), 'confirmed')
  })

  it('ends one as cancelled when the organiser’s delete turns out to have landed', async () => {
    let eventId = await confirm()
    let sent = await createEventDeleteStore(opened!.database).begin({
      at: on('2026-12-10T17:00'),
      eventId,
      key,
    })
    assert.ok(sent !== null)
    fake.remove(eventId)
    assert.equal(await run('closing', '2026-12-11T02:30'), null)
    let meeting = await meetings.find(key, on('2026-12-11T02:30'))
    assert.equal(meeting?.state, 'cancelled')
    assert.equal(meeting?.isAbandoned, false)
    assert.deepEqual(meeting?.cancelledAt, on('2026-12-10T17:00'))
  })

  it('says so when the calendar does not know the event whose delete was never answered', async () => {
    let eventId = await confirm()
    let deletes = createEventDeleteStore(opened!.database)
    await deletes.begin({ at: on('2026-12-10T17:00'), eventId, key })
    fake.forget(eventId)
    assert.equal(await run('closing', '2026-12-11T02:30'), 'Meetings not closed: 1')
    assert.equal(await stateOf(), 'confirmed')
  })

  it('waits while such a delete may still be on its way', async () => {
    let eventId = await confirm()
    let deletes = createEventDeleteStore(opened!.database)
    await deletes.begin({ at: on('2026-12-10T19:29'), eventId, key })
    assert.equal(await run('closing', '2026-12-10T19:31'), null)
    assert.equal(await stateOf(), 'confirmed')
    /* The event is still there once the delete can land no more: the meeting took place. */
    assert.equal(await run('closing', '2026-12-11T02:30'), null)
    assert.equal(await stateOf(), 'past')
  })

  it('waits for the organiser’s change that is under way', async () => {
    let eventId = await confirm()
    let change = Promise.withResolvers<void>()
    let changing = queue(key, () => change.promise)
    let closing = run('closing', '2026-12-11T02:30')
    let isClosed = false
    void closing.then(() => {
      isClosed = true
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(isClosed, false)
    fake.move(eventId, { hours: 48 })
    change.resolve()
    await changing
    assert.equal(await closing, null)
    assert.equal(await stateOf(), 'confirmed')
  })
})

/* The last date ends on 11 December, so the warning goes on the 25th and the night after it the
   meeting is cancelled. */
describe('cancelling a meeting nobody confirmed', () => {
  it('cancels it the night after the warning, and tells nobody', async () => {
    await run('closing', '2026-12-25T02:30')
    await run('reminders', '2026-12-25T08:00')
    assert.equal(notices.outbox.at(-1)?.kind, 'cancellation-warning')
    let sent = notices.outbox.length
    assert.equal(await run('closing', '2026-12-25T23:00'), null)
    assert.equal(await stateOf(), 'voting')

    let night = on('2026-12-26T02:30')
    assert.equal(await run('closing', '2026-12-26T02:30'), null)
    let meeting = await meetings.find(key, night)
    assert.equal(meeting?.state, 'cancelled')
    assert.equal(meeting?.isAbandoned, true)
    assert.deepEqual(meeting?.cancelledAt, night)
    assert.equal(notices.outbox.length, sent)
    assert.equal((await meetings.archive(EVA, { page: 1 }, night)).rows[0]?.isAbandoned, true)

    await run('closing', '2026-12-26T02:31')
    assert.deepEqual((await meetings.find(key, night))?.cancelledAt, night)
  })

  it('waits for a warning that was sent, on an earlier day', async () => {
    await run('closing', '2027-01-10T02:30')
    assert.equal(await stateOf(), 'voting')
    notices.setMode('fails')
    await run('reminders', '2027-01-10T08:00')
    await run('closing', '2027-01-11T02:30')
    assert.equal(await stateOf(), 'voting')
    notices.setMode('answers')
    await run('reminders', '2027-01-11T08:00')
    await run('closing', '2027-01-11T20:00')
    assert.equal(await stateOf(), 'voting')
    await run('closing', '2027-01-12T02:30')
    assert.equal(await stateOf(), 'cancelled')
  })

  it('leaves one whose dates were moved after the warning', async () => {
    await run('reminders', '2026-12-25T08:00')
    await opened!.database.updateMany(
      slots,
      { starts_at: '2026-12-12T18:00' },
      { where: { starts_at: '2026-12-11T18:00' } },
    )
    await run('closing', '2026-12-27T02:30')
    assert.equal(await stateOf(), 'voting')
  })

  it('finishes a confirmation first whose event exists', async () => {
    fake.setMode('loses')
    await confirm()
    fake.setMode('answers')
    await run('reminders', '2026-12-25T08:00')
    assert.equal(await run('closing', '2026-12-26T02:30'), null)
    assert.equal(await stateOf(), 'confirmed')
    await run('closing', '2026-12-27T02:30')
    assert.equal(await stateOf(), 'past')
  })

  it('cancels nothing while the calendar does not say what became of a confirmation', async () => {
    fake.setMode('drops')
    await confirm()
    await run('reminders', '2026-12-25T08:00')
    fake.setMode('unavailable')
    assert.equal(await run('closing', '2026-12-26T02:30'), 'Meetings not closed: 1')
    assert.equal(await stateOf(), 'voting')
    fake.setMode('answers')
    assert.equal(await run('closing', '2026-12-27T02:30'), null)
    assert.equal(await stateOf(), 'cancelled')
    assert.equal(await opened!.database.count(calendarEvents), 0)
  })
})

describe('deleting after 12 months', () => {
  it('keeps the event without its guest from outside the domain and its description, and deletes the meeting', async () => {
    await confirm()
    await run('closing', '2026-12-11T02:30')
    await run('retention', '2027-12-10T19:29')
    assert.equal(await stateOf(), 'past')
    assert.equal(fake.events[0]!.isStripped, false)
    assert.equal(await run('retention', '2027-12-10T19:30'), null)
    let [event] = fake.events
    assert.equal(event!.isDeleted, false)
    assert.equal(event!.isStripped, true)
    assert.deepEqual([...event!.attendees].sort(), [EVA, JAKUB])
    assert.equal(event!.texts.description, '')
    assert.equal(event!.texts.title, 'Schůze výboru')
    assert.equal(await stateOf(), undefined)
    let { database } = opened!
    let tables = [
      slots,
      invitees,
      guestLinks,
      noticesTable,
      calendarEvents,
      openLinks,
      invitedPeople,
    ]
    for (let table of tables) assert.equal(await database.count(table), 0)
  })

  it('lets a meeting go without a patch when its event has nothing left to take off', async () => {
    await confirm()
    await run('closing', '2026-12-11T02:30')
    fake.setMode('loses')
    assert.equal(await run('retention', '2027-12-10T19:30'), 'Meetings not deleted: 1')
    let { etag } = fake.events[0]!.stored
    fake.setMode('answers')
    assert.equal(await run('retention', '2027-12-11T03:10'), null)
    assert.equal(await stateOf(), undefined)
    assert.equal(fake.events[0]!.stored.etag, etag)
  })

  const UNSTRIPPED = [
    { mode: 'unavailable', what: 'the calendar does not answer' },
    { mode: 'refuses', what: 'the calendar refuses the patch' },
    { mode: 'drops', what: 'the patch never reaches the calendar' },
    { mode: 'loses', what: 'the answer to the patch is lost' },
    { mode: 'conflict', what: 'the event changed since it was read' },
  ] as const

  for (let { mode, what } of UNSTRIPPED) {
    it(`keeps a meeting until the next night when ${what}`, async () => {
      await confirm()
      await run('closing', '2026-12-11T02:30')
      if (mode === 'conflict') fake.conflictNext()
      else fake.setMode(mode)
      assert.equal(await run('retention', '2027-12-10T19:30'), 'Meetings not deleted: 1')
      assert.equal(await stateOf(), 'past')
      assert.notEqual(await opened!.database.find(invitedPeople, { email: GUEST }), null)
      fake.setMode('answers')
      assert.equal(await run('retention', '2027-12-11T03:10'), null)
      assert.equal(await stateOf(), undefined)
      assert.equal(fake.events[0]!.isDeleted, false)
      assert.equal(fake.events[0]!.attendees.includes(GUEST), false)
    })
  }

  it('deletes a meeting whose event was deleted by hand, or is not in the calendar', async () => {
    let byHand = await confirm()
    let other = await created('Redakční rada')
    let forgotten = await confirm(other)
    await run('closing', '2026-12-11T02:30')
    fake.remove(byHand)
    fake.forget(forgotten)
    assert.equal(await run('retention', '2027-12-10T19:30'), null)
    assert.equal(await stateOf(), undefined)
    assert.equal(await stateOf(other), undefined)
    assert.equal(fake.events[0]!.isDeleteTold, null)
  })

  it('keeps a meeting while its calendar is not shared with the app', async () => {
    await confirm()
    await run('closing', '2026-12-11T02:30')
    isCalendarShared = false
    assert.equal(await run('retention', '2027-12-10T19:30'), 'Meetings not deleted: 1')
    assert.equal(await stateOf(), 'past')
    isCalendarShared = true
    assert.equal(await run('retention', '2027-12-11T03:10'), null)
    assert.equal(await stateOf(), undefined)
  })

  it('keeps a young meeting whose event was given a date long past', async () => {
    await confirm()
    let { database } = opened!
    await database.updateMany(
      calendarEvents,
      { ends_at: '2025-11-01T19:30' },
      { where: { meeting_key: key } },
    )
    await database.update(meetingsTable, { key }, { state: 'past' })
    await run('retention', '2026-12-11T03:10')
    assert.equal(await stateOf(), 'past')
    assert.equal(fake.events[0]!.isStripped, false)
  })

  it('deletes the event of a cancelled meeting that still has one, and strips nothing', async () => {
    await confirm()
    await opened!.database.update(
      meetingsTable,
      { key },
      { cancelled_at: stamp(on('2026-12-09T10:00')), state: 'cancelled' },
    )
    assert.equal(await run('retention', '2027-12-09T10:00'), null)
    assert.equal(await stateOf(), undefined)
    assert.equal(fake.events[0]!.isDeleted, true)
    assert.equal(fake.events[0]!.isDeleteTold, false)
    assert.equal(fake.events[0]!.isStripped, false)
  })

  it('deletes a meeting cancelled after its date was confirmed, from its cancellation', async () => {
    await confirm()
    let cancelledAt = on('2026-12-09T10:00')
    let cancellation = createMeetingCancellation({
      calendar: fake.calendar,
      confirmation,
      eventDeletes: createEventDeleteStore(opened!.database),
      meetings,
      now: () => cancelledAt,
      queue,
    })
    assert.equal((await cancellation.cancel(key)).status, 'cancelled')
    assert.equal(fake.events[0]!.isDeleteTold, true)
    let written = await opened!.database.findMany(calendarEvents)
    assert.deepEqual(
      written.map((event) => event.deleted_at !== null),
      [true],
    )
    assert.equal(await run('retention', '2027-12-09T09:59'), null)
    assert.equal(await stateOf(), 'cancelled')
    assert.equal(await run('retention', '2027-12-09T10:00'), null)
    assert.equal(await stateOf(), undefined)
  })

  it('counts a cancelled meeting from its cancellation, and keeps an open one', async () => {
    let open = await created('Redakční rada')
    await meetings.cancel({ at: on('2026-12-02T10:00'), dropping: null, key })
    await run('retention', '2027-12-02T09:59')
    assert.equal(await stateOf(), 'cancelled')
    await run('retention', '2027-12-02T10:00')
    assert.equal(await stateOf(), undefined)
    assert.equal(await stateOf(open), 'voting')
  })

  it('deletes a guest’s name only with the last meeting that invites them', async () => {
    let other = await created('Redakční rada')
    await opened!.database.update(invitedPeople, { email: GUEST }, { name: 'Ondra Černý' })
    await meetings.cancel({ at: on('2026-12-02T10:00'), dropping: null, key })
    await meetings.cancel({ at: on('2026-12-05T10:00'), dropping: null, key: other })
    let guest = () => opened!.database.find(invitedPeople, { email: GUEST })
    await run('retention', '2027-12-03T03:10')
    assert.equal((await guest())?.name, 'Ondra Černý')
    await run('retention', '2027-12-06T03:10')
    assert.equal(await guest(), null)
  })

  it('deletes the votes that can no longer be confirmed or whose address is not invited, and no other', async () => {
    let { database } = opened!
    let link = (await database.findOne(openLinks, { where: { meeting_key: key } }))!.id
    let revoked = await created('Redakční rada')
    let revokedLink = (await database.findOne(openLinks, { where: { meeting_key: revoked } }))!.id
    await database.update(openLinks, revokedLink, { revoked_at: '2026-12-02T09:00:00.000Z' })
    let add = (name: string, openLinkId: string, changes: Partial<PendingVotesRow> = {}) =>
      database.create(pendingVotes, {
        choices: '{}',
        created_at: '2026-12-02T09:00:00.000Z',
        email: `${name}@external.test`,
        id: newRowId(),
        name,
        open_link_id: openLinkId,
        token_hash: name,
        ...changes,
      })
    let stampText = '2026-12-02T09:30:00.000Z'
    await add('confirmed', link, { confirmed_at: stampText, email: GUEST })
    /* Invited to the other meeting alone. */
    let email = 'not-invited@external.test'
    await database.create(invitedPeople, { email, kind: 'guest' })
    await database.create(invitees, { email, id: newRowId(), meeting_key: revoked })
    await add('not-invited', link, { confirmed_at: stampText })
    await add('replaced', link, { replaced_at: stampText })
    /* Its link still says for a week that a newer one took its place. */
    await add('recent', link, {
      created_at: '2026-12-03T09:00:00.000Z',
      replaced_at: stampText,
    })
    await add('revoked', revokedLink)
    await add('waiting', link)

    let names = async () => {
      let rows = await database.findMany(pendingVotes, { orderBy: ['name', 'asc'] })
      return rows.map((row) => row.name)
    }
    await run('retention', '2026-12-09T03:10')
    assert.deepEqual(await names(), ['confirmed', 'recent', 'replaced', 'revoked', 'waiting'])
    /* Voting is over since the 7th, but may still be extended for the date on the 11th. */
    await run('retention', '2026-12-10T12:00')
    assert.deepEqual(await names(), ['confirmed', 'waiting'])
    await run('retention', '2026-12-11T03:10')
    assert.deepEqual(await names(), ['confirmed'])
  })
})
