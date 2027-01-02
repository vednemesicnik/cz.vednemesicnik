import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { createMeetingCancellation } from '../calendar/cancel-meeting.server.ts'
import { createDetailsChange } from '../calendar/change-details.server.ts'
import { createDateConfirmation, type DateConfirmation } from '../calendar/confirm-date.server.ts'
import {
  createFakeCalendar,
  FAKE_PICK,
  type FakeCalendar,
} from '../calendar/fake-calendar.server.ts'
import { createMeetingQueue } from '../calendar/meeting-queue.server.ts'
import { createCalendarEventStore } from '../data/calendar-events.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createEventDeleteStore } from '../data/event-delete.server.ts'
import { createEventDetailChangeStore } from '../data/event-detail-changes.server.ts'
import { createGuestNoticeStore, type GuestNoticeStore } from '../data/guest-notices.server.ts'
import { createMeetingStore, type MeetingStore } from '../data/meetings.server.ts'
import { meetings as meetingsTable, notices as noticesTable } from '../data/schema.generated.ts'
import { createUnreachedStore } from '../data/unreached-guests.server.ts'
import { createFakeNotices, type FakeNotices } from './fake-notices.server.ts'
import { createGuestNews, type GuestNews } from './guest-news.server.ts'

/* What the guests are told over time: after a crash, a change taken back, a failed e-mail. */

const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'
const ORIGIN = 'https://schuzky.vednemesicnik.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let calendar: FakeCalendar
let confirmation: DateConfirmation
let store: GuestNoticeStore
let mail: FakeNotices
let news: GuestNews
let key: string

let later = (minutes: number) => AT.add({ minutes })

async function created(): Promise<string> {
  let result = await meetings.create({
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
    place: 'Klubovna',
    slots: [Temporal.PlainDateTime.from('2026-12-10T18:00')],
    submissionKey: 'submission',
    title: 'Schůze výboru',
  })
  if (result.status !== 'created') throw new Error(result.status)
  return result.key
}

async function confirm(at = AT): Promise<void> {
  let slotId = (await meetings.find(key, at))!.slots[0]!.id
  await confirmation.confirm({ at, hasMeet: false, key, slotId })
}

/** Moves the event by hand and has a visit at `at` find it. */
async function moveEvent(hours: number, at: Temporal.Instant): Promise<void> {
  calendar.move(calendar.events.at(-1)!.asked.id, { hours })
  await confirmation.keepHonest((await meetings.find(key, at))!, at)
}

let kinds = () => mail.outbox.map(({ kind }) => kind)

let isMarked = async () =>
  (await opened!.database.find(meetingsTable, { key }))?.has_guest_news === true

beforeEach(async () => {
  await opened?.close()
  opened = openDatabase(':memory:')
  await migrateDatabase(opened.database)
  let { database } = opened
  meetings = createMeetingStore(database)
  calendar = createFakeCalendar()
  confirmation = createDateConfirmation({
    associationCalendar: FAKE_PICK,
    calendar: calendar.calendar,
    eventDeletes: createEventDeleteStore(database),
    events: createCalendarEventStore(database),
    meetings,
    origin: ORIGIN,
  })
  store = createGuestNoticeStore(database)
  mail = createFakeNotices()
  news = createGuestNews({
    database,
    origin: ORIGIN,
    reportError: () => {},
    sendNotice: mail.send,
  })
  key = await created()
})

after(async () => {
  await opened?.close()
  opened = undefined
})

describe('what guests are told', () => {
  it('takes the mark away with the e-mail, and waits for nothing more', async () => {
    assert.equal(await isMarked(), false)
    await confirm()
    assert.equal(await isMarked(), true)
    assert.deepEqual(await store.waiting(AT), [key])
    await news.tellWaiting(AT)
    assert.deepEqual(kinds(), ['date-confirmed'])
    assert.equal(mail.outbox[0]?.to, GUEST)
    assert.equal(await isMarked(), false)
    assert.deepEqual(await store.waiting(later(60)), [])
  })

  it('is one e-mail for changes that met, and none for one taken back', async () => {
    await confirm()
    await news.tellWaiting(AT)
    await moveEvent(1, later(1))
    await moveEvent(-1, later(2))
    assert.equal(await isMarked(), true)
    await news.tellWaiting(later(2))
    assert.deepEqual(kinds(), ['date-confirmed'])
    assert.equal(await isMarked(), false)

    await moveEvent(1, later(3))
    await moveEvent(1, later(4))
    await news.tellWaiting(later(4))
    let [, changed, ...others] = mail.outbox
    assert.deepEqual(others, [])
    assert.ok(changed?.kind === 'meeting-changed')
    assert.equal(changed.before.start, '2026-12-10T18:00')
    assert.equal(changed.now.start, '2026-12-10T20:00')
  })

  it('is the date for a guest of a meeting confirmed before the app told any', async () => {
    await confirm()
    await opened!.database.update(meetingsTable, { key }, { has_guest_news: false })
    await news.tellWaiting(AT)
    assert.deepEqual(kinds(), [])
    await moveEvent(1, later(1))
    await news.tellWaiting(later(1))
    let [notice] = mail.outbox
    assert.ok(notice?.kind === 'date-confirmed')
    assert.equal(notice.now.start, '2026-12-10T19:00')
  })

  it('leaves again under its own key after the app stopped before it heard back', async () => {
    await confirm()
    let [lost] = await store.claim({ at: AT, key })
    assert.deepEqual(await store.waiting(later(14)), [])
    assert.deepEqual(await store.claim({ at: later(14), key }), [])

    await news.tellWaiting(later(16))
    assert.deepEqual(kinds(), ['date-confirmed'])
    assert.equal(mail.outbox[0]?.idempotencyKey, lost?.mailKey)
    await news.tellWaiting(later(40))
    assert.equal(mail.outbox.length, 1)
  })

  it('says what holds now when it changed since the e-mail without an answer', async () => {
    await confirm()
    let [lost] = await store.claim({ at: AT, key })
    await moveEvent(1, later(20))
    await news.tellWaiting(later(20))
    let [notice, ...others] = mail.outbox
    assert.deepEqual(others, [])
    assert.ok(notice?.kind === 'date-confirmed')
    assert.equal(notice.now.start, '2026-12-10T19:00')
    assert.notEqual(notice.idempotencyKey, lost?.mailKey)
    let old = await opened!.database.find(noticesTable, lost!.noticeId)
    assert.equal(old?.status, 'failed')
  })

  it('does not repeat an e-mail that failed, and corrects it once its change is undone', async () => {
    await confirm()
    await news.tellWaiting(AT)
    mail.setMode('fails')
    await moveEvent(1, later(1))
    await news.tellWaiting(later(1))
    mail.setMode('answers')
    await news.tellWaiting(later(60))
    assert.deepEqual(kinds(), ['date-confirmed'])

    await moveEvent(-1, later(61))
    await news.tellWaiting(later(61))
    let changed = mail.outbox[1]
    assert.ok(changed?.kind === 'meeting-changed')
    assert.equal(changed.before.start, '2026-12-10T19:00')
    assert.equal(changed.now.start, '2026-12-10T18:00')
  })

  it('claims each e-mail once for two at the same time', async () => {
    await confirm()
    let claims = await Promise.all([store.claim({ at: AT, key }), store.claim({ at: AT, key })])
    assert.equal(claims.flat().length, 1)
  })

  it('reports an error and never throws, for whoever asked has done their work', async () => {
    let errors: unknown[] = []
    await confirm()
    let broken = createGuestNews({
      database: opened!.database,
      origin: ORIGIN,
      reportError: (error) => errors.push(error),
      sendNotice: () => Promise.reject(new Error('the line broke')),
    })
    await broken.tellWaiting(AT)
    assert.equal(errors.length, 1)
  })
})

describe('a page that waits for the e-mails', () => {
  /** When a page that can wait no longer sent its request. */
  let longAgo = () => performance.now() - 40_000

  /** The mail service holds every e-mail until `release`. */
  function held(): { release(): void; slow: GuestNews } {
    let gate = Promise.withResolvers<void>()
    let slow = createGuestNews({
      clock: () => later(1),
      database: opened!.database,
      origin: ORIGIN,
      reportError: () => {},
      async sendNotice(notice) {
        await gate.promise
        return mail.send(notice)
      },
    })
    return { release: gate.resolve, slow }
  }

  it('says how many left, and after 40 seconds nothing, while they still go', async () => {
    await confirm()
    let { release, slow } = held()
    assert.equal(await slow.tell(key, longAgo()), 0)
    assert.deepEqual(kinds(), [])
    release()
    await slow.idle()
    assert.deepEqual(kinds(), ['date-confirmed'])
    let notice = await opened!.database.findOne(noticesTable, {
      where: { kind: 'date-confirmed', meeting_key: key },
    })
    assert.equal(notice?.status, 'sent')

    await moveEvent(1, later(1))
    assert.equal(await slow.tell(key, performance.now()), 1)
  })

  it('has its cancellation leave after the e-mail a visit is still sending', async () => {
    await confirm()
    await news.tellWaiting(AT)
    calendar.remove(calendar.events.at(-1)!.asked.id)
    await confirmation.keepHonest((await meetings.find(key, later(1)))!, later(1))
    let { release, slow } = held()
    slow.tellSoon(key)
    /* Once it is claimed, the visit's e-mail is on its way. */
    while (await isMarked()) await new Promise((resolve) => setTimeout(resolve, 1))

    let result = await meetings.cancel({ at: later(2), dropping: null, key })
    assert.ok(result.status === 'cancelled')
    let sent = slow.sendInTurn(
      key,
      'Cancellation',
      result.cancellations,
      (email, link) => ({
        dates: [],
        idempotencyKey: email.mailKey,
        isGuest: email.isGuest,
        isToldByCalendar: false,
        kind: 'cancellation',
        link,
        meeting: mail.outbox[0]!.meeting,
        organiser: { email: JAKUB, name: 'Jakub Novák' },
        to: email.email,
      }),
      performance.now(),
    )
    release()
    assert.equal(await sent, 2)
    assert.deepEqual(kinds(), ['date-confirmed', 'date-dropped', 'cancellation', 'cancellation'])
  })
})

describe('the mark', () => {
  it('is set by another place alone, not by a title or a description', async () => {
    await confirm()
    await news.tellWaiting(AT)
    let { database } = opened!
    let details = createDetailsChange({
      calendar: calendar.calendar,
      confirmation,
      detailChanges: createEventDetailChangeStore(database),
      eventDeletes: createEventDeleteStore(database),
      events: createCalendarEventStore(database),
      meetings,
      now: () => later(1),
      origin: ORIGIN,
      queue: createMeetingQueue(),
    })
    let drawn = { description: '', place: 'Klubovna', title: 'Schůze výboru' }
    let typed = { ...drawn, description: 'Program', title: 'Porada' }
    await details.change({ form: { ...typed, drawn }, key })
    assert.equal(await isMarked(), false)
    await details.change({ form: { ...typed, drawn: typed, place: 'Kavárna' }, key })
    assert.equal(await isMarked(), true)
  })

  it('stays while a cancellation waits for the calendar, then tells of it', async () => {
    await confirm()
    await news.tellWaiting(AT)
    await moveEvent(1, later(1))
    let cancellation = createMeetingCancellation({
      calendar: calendar.calendar,
      confirmation,
      eventDeletes: createEventDeleteStore(opened!.database),
      meetings,
      now: () => later(2),
      queue: createMeetingQueue(),
    })
    calendar.setMode('loses')
    await cancellation.cancel(key)
    await news.tellWaiting(later(2))
    assert.deepEqual(kinds(), ['date-confirmed'])
    assert.equal(await isMarked(), true)

    calendar.setMode('answers')
    await confirmation.keepHonest((await meetings.find(key, later(3)))!, later(3))
    await news.tellWaiting(later(3))
    assert.deepEqual(kinds(), ['date-confirmed', 'cancellation'])
  })
})

describe('whom an e-mail did not reach', () => {
  it('counts a cancellation to everybody that nobody answered for 15 minutes', async () => {
    let { unreached } = createUnreachedStore(opened!.database)
    await meetings.cancel({ at: AT, dropping: null, key })
    assert.equal(await unreached(key, later(14)), null)
    assert.deepEqual(await unreached(key, later(15)), {
      about: 'cancellation',
      addresses: [EVA, GUEST],
    })
  })

  it('ends with the meeting, and 14 days after a cancellation', async () => {
    let { unreached } = createUnreachedStore(opened!.database)
    mail.setMode('fails')
    await confirm()
    await news.tellWaiting(AT)
    assert.deepEqual(await unreached(key, later(1)), {
      about: 'when-and-where',
      addresses: [GUEST],
    })
    assert.equal(await unreached(key, Temporal.Instant.from('2026-12-10T18:30:00Z')), null)

    let cancellation = createMeetingCancellation({
      calendar: calendar.calendar,
      confirmation,
      eventDeletes: createEventDeleteStore(opened!.database),
      meetings,
      now: () => later(2),
      queue: createMeetingQueue(),
    })
    await cancellation.cancel(key)
    await news.tellWaiting(later(2))
    let days = (count: number) => later(2).add({ hours: 24 * count })
    assert.equal((await unreached(key, days(13)))?.about, 'cancellation')
    assert.equal(await unreached(key, days(14)), null)
  })
})
