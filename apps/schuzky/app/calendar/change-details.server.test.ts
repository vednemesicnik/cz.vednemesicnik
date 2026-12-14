import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import {
  type CalendarEventStore,
  createCalendarEventStore,
} from '../data/calendar-events.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createEventDeleteStore } from '../data/event-delete.server.ts'
import {
  createEventDetailChangeStore,
  type EventDetailChangeStore,
} from '../data/event-detail-changes.server.ts'
import { createMeetingStore, type Meeting, type MeetingStore } from '../data/meetings.server.ts'
import type { Details } from '../domain/detail-texts.ts'
import { type DetailsForm, redrawnDetails, storedDetails } from '../domain/details-change.ts'
import type { Calendar, ChangeResult, EventChange } from './calendar.server.ts'
import { createMeetingCancellation, type MeetingCancellation } from './cancel-meeting.server.ts'
import { createDateChange, type DateChange } from './change-date.server.ts'
import { createDetailsChange, type DetailsChange } from './change-details.server.ts'
import { createDateConfirmation, type DateConfirmation } from './confirm-date.server.ts'
import { createFakeCalendar, FAKE_PICK, type FakeCalendar } from './fake-calendar.server.ts'
import { createMeetingQueue } from './meeting-queue.server.ts'

/* Changing a confirmed meeting's title, description and place: its event first, its texts second. */

/* 1 December in Prague; the date confirmed is 10 December, 18:00–19:30. */
const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const DURING = Temporal.Instant.from('2026-12-10T18:29:00Z')
const OVER = Temporal.Instant.from('2026-12-10T18:30:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const GUEST = 'petra.dvorakova@external.test'
const ORIGIN = 'https://schuzky.vednemesicnik.test'
const TEXTS = { description: 'Program: rozpočet.', place: 'Klubovna', title: 'Schůze výboru' }

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let events: CalendarEventStore
let detailChanges: EventDetailChangeStore
let fake: FakeCalendar
let confirmation: DateConfirmation
let cancellation: MeetingCancellation
let dateChange: DateChange
let detailsChange: DetailsChange
let clock: Temporal.Instant
let key: string

/**
 * The change of the texts, with the calendar's answer to it replaced by `change`, and what comes of
 * reading the event before it by `keepHonest`.
 */
let over: (change: Calendar['change'], keepHonest?: DateConfirmation['keepHonest']) => DetailsChange

async function found(): Promise<Meeting> {
  let meeting = await meetings.find(key, clock)
  if (meeting === null) throw new Error('no meeting')
  return meeting
}

/** Saves a form drawn from the meeting's first texts, with `texts` typed over them. */
function save(texts: Partial<Details>, through = detailsChange) {
  return through.change({ form: { ...storedDetails(TEXTS), ...texts }, key })
}

/** What the event's description says for a meeting whose own is `description`. */
function inEvent(description: string): string {
  return `${description}\n\nStránka schůzky: ${ORIGIN}/m/${key}`
}

/**
 * Asserts what the meeting and its event say, `TEXTS` but for what is given, and how many changes
 * Google told the guests of; `byHand` is what only the event says.
 */
async function assertSays(
  changes: number,
  texts: Partial<Details> = {},
  byHand: Partial<Details> = {},
) {
  let expected = { ...TEXTS, ...texts }
  let { description, place, title } = await found()
  assert.deepEqual({ description, place, title }, expected)
  assert.equal(fake.events.length, 1)
  let [entry] = fake.events
  assert.deepEqual(entry?.texts, {
    ...expected,
    description: inEvent(expected.description),
    ...byHand,
  })
  assert.equal(entry?.changes, changes)
}

/** A change that loses its answer and reaches the calendar only once the test says so. */
function late() {
  let land: () => Promise<ChangeResult> = () => assert.fail('nothing was sent')
  let through = over(async (...sent) => {
    land = () => fake.calendar.change(...sent)
    return { status: 'lost' }
  })
  return { land: () => land(), through }
}

let eventId = () => fake.events[0]!.asked.id

/** A visit to the meeting, which reads its event. */
async function visit() {
  return confirmation.keepHonest(await found(), clock)
}

beforeEach(async () => {
  await opened?.close()
  opened = openDatabase(':memory:')
  await migrateDatabase(opened.database)
  clock = AT
  meetings = createMeetingStore(opened.database)
  events = createCalendarEventStore(opened.database)
  detailChanges = createEventDetailChangeStore(opened.database)
  let eventDeletes = createEventDeleteStore(opened.database)
  fake = createFakeCalendar()
  confirmation = createDateConfirmation({
    associationCalendar: FAKE_PICK,
    calendar: fake.calendar,
    eventDeletes,
    events,
    meetings,
    origin: ORIGIN,
  })
  let shared = {
    calendar: fake.calendar,
    confirmation,
    detailChanges,
    eventDeletes,
    events,
    meetings,
    now: () => clock,
    origin: ORIGIN,
    queue: createMeetingQueue(),
  }
  cancellation = createMeetingCancellation(shared)
  dateChange = createDateChange(shared)
  detailsChange = createDetailsChange(shared)
  over = (change, keepHonest = confirmation.keepHonest) =>
    createDetailsChange({
      ...shared,
      calendar: { change },
      confirmation: { keepHonest },
      queue: createMeetingQueue(),
    })
  let created = await meetings.create({
    areVotesVisible: true,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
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
    slots: ['2026-12-10T18:00', '2026-12-11T18:00'].map((start) =>
      Temporal.PlainDateTime.from(start),
    ),
    submissionKey: 'submission-change-details',
    ...TEXTS,
  })
  if (created.status !== 'created') throw new Error(created.status)
  key = created.key
  let slotId = (await found()).slots[0]!.id
  await confirmation.confirm({ at: AT, hasMeet: true, key, slotId })
})

after(async () => {
  await opened?.close()
  opened = undefined
})

describe('changing a confirmed meeting’s texts', () => {
  it('changes the event once, then the meeting, and keeps the time, the guests and Meet', async () => {
    let before = fake.events[0]!
    let { asked, stored } = before
    let texts = { description: 'Program: volby.', place: 'Kavárna', title: 'Porada výboru' }
    assert.deepEqual(await save(texts), { isSent: true, status: 'saved' })

    await assertSays(1, texts)
    let [entry] = fake.events
    assert.deepEqual(entry?.asked, asked)
    assert.equal(entry?.stored.start.toString(), stored.start.toString())
    assert.equal(entry?.stored.end.toString(), stored.end.toString())
    assert.equal(entry?.stored.meetLink, stored.meetLink)
    let meeting = await found()
    assert.equal(meeting.state, 'confirmed')
    assert.equal(meeting.confirmedEvent?.etag, entry?.stored.etag)
    assert.equal(meeting.confirmedEvent?.isMoved, false)
  })

  it('sends only the fields the organiser changed', async () => {
    let sent: EventChange[] = []
    let through = over((...change) => {
      sent.push(change[1])
      return fake.calendar.change(...change)
    })
    await save({ place: 'Kavárna' }, through)
    assert.deepEqual(
      sent.map(({ changeId, ...texts }: EventChange & { changeId?: string }) => [
        typeof changeId,
        texts,
      ]),
      [['string', { place: 'Kavárna' }]],
    )
  })

  it('empties the description and the place, and keeps the link back to the meeting', async () => {
    assert.deepEqual(await save({ description: '', place: '' }), { isSent: true, status: 'saved' })
    let link = `Stránka schůzky: ${ORIGIN}/m/${key}`
    await assertSays(1, { description: '', place: '' }, { description: link })
  })

  it('sends nothing for a form as it was drawn', async () => {
    let through = over(() => assert.fail('something was sent'))
    assert.deepEqual(await save({}, through), { isSent: false, status: 'saved' })
    await assertSays(0)
  })

  it('leaves a field the organiser did not change as somebody rewrote it by hand', async () => {
    fake.rewrite(eventId(), { place: 'Sál v přízemí' })
    await save({ title: 'Porada' })
    await assertSays(1, { title: 'Porada' }, { place: 'Sál v přízemí' })
  })

  it('writes over a hand edit of the field the organiser changed', async () => {
    fake.rewrite(eventId(), { place: 'Sál v přízemí' })
    await save({ place: 'Kavárna' })
    await assertSays(1, { place: 'Kavárna' })
  })

  it('does not put back what another tab has saved since the form was drawn', async () => {
    await save({ place: 'Kavárna' })
    await save({ title: 'Porada' })
    await assertSays(2, { place: 'Kavárna', title: 'Porada' })
  })

  it('changes neither the event nor the meeting when Google refuses or cannot be reached', async () => {
    for (let [mode, reason, isCalendarAnswering] of [
      ['refuses', 'refused', true],
      ['unavailable', 'unavailable', false],
    ] as const) {
      fake.setMode(mode)
      assert.deepEqual(await save({ place: 'Kavárna' }), {
        isCalendarAnswering,
        reason,
        status: 'failed',
      })
      fake.setMode('answers')
      await visit()
      await assertSays(0)
    }
  })

  it('takes an event under way and refuses one that has ended', async () => {
    clock = DURING
    assert.equal((await save({ place: 'Kavárna' })).status, 'saved')
    clock = OVER
    assert.deepEqual(await save({ place: 'Sál' }), { status: 'not-open' })
    await assertSays(1, { place: 'Kavárna' })
  })
})

describe('a change of the texts whose answer was lost', () => {
  it('is saved at once when it landed', async () => {
    fake.setMode('loses')
    assert.deepEqual(await save({ place: 'Kavárna' }), { isSent: true, status: 'saved' })
    await assertSays(1, { place: 'Kavárna' })
  })

  it('is not known while the event does not carry it, and can be sent again at once', async () => {
    fake.setMode('drops')
    assert.deepEqual(await save({ place: 'Kavárna' }), {
      isCalendarAnswering: true,
      status: 'lost',
    })
    await assertSays(0)

    fake.setMode('answers')
    assert.deepEqual(await save({ place: 'Kavárna' }), { isSent: true, status: 'saved' })
    await assertSays(1, { place: 'Kavárna' })
  })

  it('reaches the meeting at the next visit when the calendar could not be read either', async () => {
    let through = over(async (...sent) => {
      await fake.calendar.change(...sent)
      fake.setMode('unavailable')
      return { status: 'lost' }
    })
    assert.deepEqual(await save({ place: 'Kavárna' }, through), {
      isCalendarAnswering: false,
      status: 'lost',
    })
    assert.equal((await found()).place, 'Klubovna')

    fake.setMode('answers')
    assert.equal(await visit(), 'changed')
    await assertSays(1, { place: 'Kavárna' })
  })

  it('reaches the meeting after the event was moved and answered to as well', async () => {
    let { land, through } = late()
    await save({ place: 'Kavárna' }, through)
    await land()
    fake.move(eventId(), { hours: 1 })
    fake.answer(eventId())
    await visit()
    await assertSays(1, { place: 'Kavárna' })
    assert.equal((await found()).confirmedEvent?.isMoved, true)
  })

  it('cannot land over a later change', async () => {
    let { land, through } = late()
    await save({ place: 'Kavárna' }, through)
    assert.equal((await save({ place: 'Sál' })).status, 'saved')
    assert.deepEqual(await land(), { status: 'conflict' })
    await assertSays(1, { place: 'Sál' })
  })

  it('is told from the next one that is lost too', async () => {
    let first = late()
    await save({ place: 'Kavárna' }, first.through)
    let second = late()
    await save({ title: 'Porada' }, second.through)
    await first.land()
    assert.deepEqual(await second.land(), { status: 'conflict' })
    await visit()
    await assertSays(1, { place: 'Kavárna' })
  })

  it('gives way to the old text put back', async () => {
    let { land, through } = late()
    let form: DetailsForm = { ...storedDetails(TEXTS), place: 'Kavárna' }
    await through.change({ form, key })
    let again = { ...redrawnDetails(await found(), form), place: TEXTS.place }
    await land()
    assert.deepEqual(await detailsChange.change({ form: again, key }), {
      isSent: true,
      status: 'saved',
    })
    await assertSays(2)
  })

  it('cannot land after the old text put back', async () => {
    let { land, through } = late()
    let form: DetailsForm = { ...storedDetails(TEXTS), place: 'Kavárna' }
    await through.change({ form, key })
    let again = { ...redrawnDetails(await found(), form), place: TEXTS.place }
    assert.equal((await detailsChange.change({ form: again, key })).status, 'saved')
    assert.deepEqual(await land(), { status: 'conflict' })
    await assertSays(1)
  })

  it('is not taken for the old text put back while the calendar cannot be read', async () => {
    let form: DetailsForm = { ...storedDetails(TEXTS), place: 'Kavárna' }
    let through = over(async (...sent) => {
      await fake.calendar.change(...sent)
      fake.setMode('unavailable')
      return { status: 'lost' }
    })
    await through.change({ form, key })
    let again = { ...redrawnDetails(await found(), form), place: TEXTS.place }
    let refusing = over(async () => ({ status: 'conflict' }))
    assert.deepEqual(await refusing.change({ form: again, key }), {
      isCalendarAnswering: false,
      reason: 'refused',
      status: 'failed',
    })
    /* An answer lost for the old text as well does not make it saved: the meeting says it anyway. */
    let losing = over(async () => ({ status: 'lost' }))
    assert.equal((await losing.change({ form: again, key })).status, 'lost')

    fake.setMode('answers')
    assert.equal((await detailsChange.change({ form: again, key })).status, 'saved')
    await assertSays(2)
  })

  it('is not sent again once it landed', async () => {
    let { land, through } = late()
    let form: DetailsForm = { ...storedDetails(TEXTS), place: 'Kavárna' }
    await through.change({ form, key })
    let again = redrawnDetails(await found(), form)
    await land()
    assert.deepEqual(await detailsChange.change({ form: again, key }), {
      isSent: false,
      status: 'saved',
    })
    await assertSays(1, { place: 'Kavárna' })
  })

  it('is not taken for the old text put back when a visitor has just stored it', async () => {
    let { land, through } = late()
    let form: DetailsForm = { ...storedDetails(TEXTS), place: 'Kavárna' }
    await through.change({ form, key })
    let again = { ...redrawnDetails(await found(), form), place: TEXTS.place }
    await land()
    let silent = over(fake.calendar.change, async () => {
      await visit()
      return 'silent'
    })
    assert.deepEqual(await silent.change({ form: again, key }), { isSent: true, status: 'saved' })
    await assertSays(2)
  })

  it('is saved when the same texts sent before it are the ones that landed', async () => {
    let first = late()
    let form: DetailsForm = { ...storedDetails(TEXTS), place: 'Kavárna' }
    await first.through.change({ form, key })
    let retried = over(async () => {
      await first.land()
      return { status: 'lost' }
    })
    assert.deepEqual(await retried.change({ form: redrawnDetails(await found(), form), key }), {
      isSent: true,
      status: 'saved',
    })
    await assertSays(1, { place: 'Kavárna' })
  })

  it('is sent again at once when the event has changed without it', async () => {
    let sent = 0
    let through = over(async (...change) => {
      sent += 1
      if (sent > 1) return fake.calendar.change(...change)
      fake.answer(eventId())
      return { status: 'lost' }
    })
    assert.equal((await save({ place: 'Kavárna' }, through)).status, 'saved')
    assert.equal(sent, 2)
    await assertSays(1, { place: 'Kavárna' })
  })

  it('is saved although the event ended while the calendar was asked', async () => {
    let through = over(async (...sent) => {
      await fake.calendar.change(...sent)
      clock = OVER
      return { status: 'lost' }
    })
    assert.equal((await save({ place: 'Kavárna' }, through)).status, 'saved')
    await assertSays(1, { place: 'Kavárna' })
  })

  it('is not known when the event ended and does not carry it', async () => {
    let through = over(async () => {
      clock = OVER
      return { status: 'lost' }
    })
    assert.equal((await save({ place: 'Kavárna' }, through)).status, 'lost')
    await assertSays(0)
  })
})

describe('an event changed in the calendar while the texts are saved', () => {
  it('takes the change over an answer to the invitation that came after the read', async () => {
    let answered = false
    let raced = over((...sent) => {
      if (!answered) fake.answer(eventId())
      answered = true
      return fake.calendar.change(...sent)
    })
    assert.deepEqual(await save({ place: 'Kavárna' }, raced), { isSent: true, status: 'saved' })
    await assertSays(1, { place: 'Kavárna' })
  })

  it('gives up after three answers in a row, with nothing changed', async () => {
    let raced = over((...sent) => {
      fake.answer(eventId())
      return fake.calendar.change(...sent)
    })
    assert.deepEqual(await save({ place: 'Kavárna' }, raced), {
      isCalendarAnswering: true,
      reason: 'refused',
      status: 'failed',
    })
    await assertSays(0)
  })

  it('leaves the meeting waiting for its date when the event was deleted', async () => {
    let raced = over((...sent) => {
      fake.remove(eventId())
      return fake.calendar.change(...sent)
    })
    assert.deepEqual(await save({ place: 'Kavárna' }, raced), { status: 'not-open' })
    let meeting = await found()
    assert.equal(meeting.state, 'pick')
    assert.equal(meeting.place, 'Klubovna')
  })
})

describe('a change of the texts beside a cancellation and a change of the date', () => {
  it('does not change an event whose delete waits for its answer', async () => {
    fake.setMode('drops')
    await cancellation.cancel(key)
    fake.setMode('answers')
    assert.deepEqual(await save({ place: 'Kavárna' }), {
      isCalendarAnswering: true,
      status: 'cancelling',
    })
    fake.setMode('unavailable')
    assert.deepEqual(await save({ place: 'Kavárna' }), {
      isCalendarAnswering: false,
      status: 'cancelling',
    })
    await assertSays(0)
  })

  it('forgets a cancellation that failed once the texts have changed, and not before', async () => {
    fake.setMode('drops')
    await cancellation.cancel(key)
    clock = AT.add({ minutes: 6 })
    fake.setMode('answers')
    await save({})
    assert.notEqual((await found()).confirmedEvent?.cancelAttempt?.failedAt ?? null, null)

    await save({ place: 'Kavárna' })
    assert.equal((await found()).confirmedEvent?.cancelAttempt, null)
  })

  it('refuses a meeting cancelled before', async () => {
    await cancellation.cancel(key)
    assert.deepEqual(await save({ place: 'Kavárna' }), { status: 'not-open' })
    assert.equal(fake.events[0]?.changes, 0)
  })

  it('waits for a change of the date sent at once, and both hold', async () => {
    let { confirmedEvent, slots } = await found()
    let { endsAt, startsAt } = confirmedEvent!
    let both = await Promise.all([
      dateChange.change({ from: { endsAt, startsAt }, key, slotId: slots[1]!.id }),
      save({ place: 'Kavárna' }),
    ])
    assert.deepEqual(
      both.map(({ status }) => status),
      ['changed', 'saved'],
    )
    await assertSays(2, { place: 'Kavárna' })
    assert.equal((await found()).confirmedEvent?.slotId, slots[1]!.id)
  })
})

describe('the texts a stored event brings with it', () => {
  let begin = async (etag = fake.events[0]!.stored.etag) =>
    detailChanges.begin({ at: clock, etag, eventId: eventId(), key, texts: { place: 'Kavárna' } })

  it('are not written over an `etag` that has moved on', async () => {
    let changeId = await begin()
    let event = { ...fake.events[0]!.stored, changeId, etag: '"late"' }
    await events.takeFound({ event, key, previousEtag: '"another"' })
    assert.equal((await found()).place, 'Klubovna')

    await events.takeFound({ event, key, previousEtag: fake.events[0]!.stored.etag })
    assert.equal((await found()).place, 'Kavárna')
  })

  it('are none for an id the app did not write for this event', async () => {
    await begin()
    let { stored } = fake.events[0]!
    let event = { ...stored, changeId: 'somebody-else', etag: '"next"' }
    await events.takeFound({ event, key, previousEtag: stored.etag })
    let meeting = await found()
    assert.equal(meeting.place, 'Klubovna')
    assert.equal(meeting.confirmedEvent?.etag, '"next"')
  })

  it('are begun only for a live event that has not ended', async () => {
    assert.equal(typeof (await begin()), 'string')
    assert.equal(await begin('"another"'), null)
    clock = OVER
    assert.equal(await begin(), null)
    clock = AT
    fake.remove(eventId())
    await visit()
    assert.equal(await begin(), null)
  })

  it('are kept only while they may land, and go with the event', async () => {
    let kept = async () => {
      let rows = await opened!.database.exec(sql`SELECT id FROM event_detail_changes`)
      return (rows.rows ?? []).map((row) => row['id'])
    }
    let sent = await begin()
    fake.setMode('refuses')
    await save({ title: 'Porada' })
    assert.deepEqual(await kept(), [sent])

    fake.setMode('answers')
    fake.answer(eventId())
    await visit()
    assert.deepEqual(await kept(), [])
    assert.equal((await found()).place, 'Klubovna')

    await begin()
    await opened!.database.exec(sql`DELETE FROM meetings WHERE key = ${key}`)
    assert.deepEqual(await kept(), [])
  })
})
