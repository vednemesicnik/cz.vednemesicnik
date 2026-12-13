import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createSignedInUntilCookie } from '../../auth/session.server.ts'
import type { AvailabilityAnswer } from '../../domain/public/date-availability.ts'
import { MAX_INVITEES } from '../../domain/public/invitees.ts'
import { stamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { ENVIRONMENT, EVA, JAKUB, MARIE, ORIGIN } from '../../test-app.server.ts'
import { MAX_ASKED_DATES } from './date-availability.ts'
import {
  type Browser,
  create,
  dump,
  GUEST,
  guestBrowser,
  inDays,
  KAREL,
  keyOf,
  members,
  organiser,
  setState,
  signedIn,
  startMeetings,
  testApp,
  vote,
  write,
} from './meeting-steps.server.ts'

type Fields = Record<string, string | string[]>

const NEW = routes.meetings.newAvailability.href()

/** Eva and Karel are busy from 17:00 to 20:00 in a week. */
function fillCalendars(): void {
  for (let email of [KAREL, EVA.email]) {
    testApp.calendar.addBusy(email, {
      end: Temporal.PlainDateTime.from(`${inDays(7)}T20:00`),
      start: Temporal.PlainDateTime.from(`${inDays(7)}T17:00`),
    })
  }
}

/** What the rows of a form send: two dates, an hour long, about Eva, Karel and a guest. */
function asked(): Fields {
  return {
    duration: '60',
    invitee: [EVA.email, KAREL, GUEST],
    slot_day: [inDays(7), inDays(14)],
    slot_time: ['18:00', '18:00'],
  }
}

async function ask(browser: Browser, path: string, fields: Fields = {}): Promise<Response> {
  let token = await browser.csrfToken(routes.home.href())
  testApp.calendar.forgetBusyCalls()
  return browser.post(path, { _csrf: token, ...asked(), ...fields })
}

async function answerOf(response: Response): Promise<AvailabilityAnswer> {
  assert.equal(response.status, 200)
  return (await response.json()) as AvailabilityAnswer
}

/** The addresses the calendar was asked about since the last `ask`. */
function askedAbout(): string[] {
  return testApp.calendar.busyCalls.flatMap((call) => call.addresses).sort()
}

/** Refused, and no calendar asked. */
function assertRefused(response: Response, status: number): void {
  assert.equal(response.status, status)
  assert.deepEqual(testApp.calendar.busyCalls, [])
}

describe('Who is free at the dates of a new meeting (12a)', () => {
  beforeEach(async () => {
    await startMeetings('availability')
    fillCalendars()
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('counts the organiser with the invitees and names who is busy', async () => {
    let response = await ask(await organiser(), NEW)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(await answerOf(response), {
      dates: [
        { busy: [EVA.email, KAREL], day: inDays(7), free: 1, time: '18:00', unknown: 1 },
        { busy: [], day: inDays(14), free: 3, time: '18:00', unknown: 1 },
      ],
      isSilent: false,
    })
  })

  it('never asks about a guest, nor about more people than a meeting takes', async () => {
    let jakub = await organiser()
    await ask(jakub, NEW)
    assert.deepEqual(new Set(askedAbout()), new Set([EVA.email, JAKUB.email, KAREL]))

    testApp.app.forgetFreeBusy()
    let answer = await answerOf(
      await ask(jakub, NEW, { invitee: members(70), slot_day: inDays(7), slot_time: '18:00' }),
    )
    assert.equal(new Set(askedAbout()).size, MAX_INVITEES)
    let [date] = answer.dates
    assert.equal(date?.free, MAX_INVITEES)
    assert.equal(date?.unknown, 71 - MAX_INVITEES)
  })

  it('counts an address once, however it is written', async () => {
    let answer = await answerOf(
      await ask(await organiser(), NEW, {
        invitee: [` ${EVA.email.toUpperCase()}`, EVA.email, JAKUB.email],
        slot_day: inDays(7),
        slot_time: '18:00',
      }),
    )
    assert.deepEqual(answer.dates, [
      { busy: [EVA.email], day: inDays(7), free: 1, time: '18:00', unknown: 0 },
    ])
  })

  it('answers for complete dates ahead alone, each with the day and time as sent', async () => {
    let jakub = await organiser()
    let answer = await answerOf(
      await ask(jakub, NEW, {
        slot_day: ['', inDays(3), inDays(-3), inDays(7), inDays(7)],
        slot_time: ['', '', '18:00', '18:00', '18:00'],
      }),
    )
    assert.deepEqual(
      answer.dates.map(({ day, time }) => [day, time]),
      [[inDays(7), '18:00']],
    )

    let none = await answerOf(await ask(jakub, NEW, { duration: 'other', duration_other: '5' }))
    assert.deepEqual(none, { dates: [], isSilent: false })
    assert.deepEqual(testApp.calendar.busyCalls, [])
  })

  it('answers for a limited number of dates', async () => {
    let many = Array.from({ length: MAX_ASKED_DATES + 5 }, (_, index) => inDays(7 + index))
    let { dates } = await answerOf(
      await ask(await organiser(), NEW, { slot_day: many, slot_time: many.map(() => '18:00') }),
    )
    assert.deepEqual(
      dates.map((date) => date.day),
      many.slice(0, MAX_ASKED_DATES),
    )
  })

  it('keeps the time as sent where the clocks skip it', async () => {
    let year = Temporal.Now.plainDateISO('Europe/Prague').year + 1
    let march = Temporal.PlainDate.from({ day: 31, month: 3, year })
    let sunday = march.subtract({ days: march.dayOfWeek % 7 }).toString()
    let answer = await answerOf(
      await ask(await organiser(), NEW, { slot_day: sunday, slot_time: '02:30' }),
    )
    assert.deepEqual(
      answer.dates.map(({ day, time }) => [day, time]),
      [[sunday, '02:30']],
    )
  })

  it('says that a calendar did not answer, and the meeting is still created', async () => {
    testApp.calendar.setMode('unavailable')
    let jakub = await organiser()
    let answer = await answerOf(await ask(jakub, NEW))
    assert.equal(answer.isSilent, true)
    assert.deepEqual(
      answer.dates.map((date) => date.unknown),
      [4, 4],
    )
    assert.equal((await create(jakub)).status, 303)
  })

  it('writes nothing to the database and no address to the log', async (t) => {
    // The app takes the console's `log` when it starts.
    let log = t.mock.method(console, 'log', () => {})
    await testApp.close()
    await startMeetings('availability-log')
    let jakub = await organiser()
    let token = await jakub.csrfToken(routes.home.href())
    let before = await dump()
    await answerOf(await jakub.post(NEW, { _csrf: token, ...asked() }))
    assert.equal(await dump(), before)
    let lines = log.mock.calls.map((call) => String(call.arguments[0]))
    assert.equal(lines.filter((line) => line.includes(` POST ${NEW} 200 `)).length, 1)
    assert.doesNotMatch(lines.join('\n'), /@|%40/)
  })

  it('answers nobody but an organiser', async () => {
    assertRefused(await ask(await signedIn(EVA), NEW), 403)
    assertRefused(await ask(testApp.browser(), NEW), 401)

    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    assertRefused(await ask(await guestBrowser(key), NEW), 401)

    testApp.calendar.forgetBusyCalls()
    assertRefused(await jakub.post(NEW, asked()), 403)
  })

  it('leaves the word about an expired sign-in to the save', async () => {
    let jakub = await organiser()
    let token = await jakub.csrfToken(routes.meetings.new.href())
    jakub.forgetCookie('schuzky_session')
    let past = Temporal.Now.instant().subtract({ hours: 1 })
    jakub.keepCookie(await createSignedInUntilCookie(ENVIRONMENT).serialize(stamp(past)))

    assertRefused(await jakub.post(NEW, { _csrf: token, ...asked() }), 401)
    let saved = await jakub.post(routes.meetings.create.href(), { _csrf: token }, ORIGIN, {
      Referer: `${ORIGIN}${routes.meetings.new.href()}`,
    })
    assert.match(saved.headers.get('Location') ?? '', /^\/sign-in\?.*error=expired/)
  })
})

describe('Who is free at a new date of a meeting (14f)', () => {
  beforeEach(async () => {
    await startMeetings('meeting-availability')
    fillCalendars()
  })

  afterEach(async () => {
    await testApp.close()
  })

  async function meeting() {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    testApp.app.forgetFreeBusy()
    return { jakub, key, path: routes.meetings.availability.href({ key }) }
  }

  it('takes the people from the meeting, not from what was sent', async () => {
    let { jakub, path } = await meeting()
    let answer = await answerOf(await ask(jakub, path, { invitee: MARIE.email }))
    assert.deepEqual(answer.dates[0], {
      busy: [EVA.email, KAREL],
      day: inDays(7),
      free: 1,
      time: '18:00',
      unknown: 1,
    })
    assert.deepEqual(new Set(askedAbout()), new Set([EVA.email, JAKUB.email, KAREL]))
  })

  it('takes the length from the form until somebody votes, then from the meeting', async () => {
    let { jakub, key, path } = await meeting()
    // From 16:15: half an hour ends before Eva's calendar is taken, the meeting's 90 minutes do not.
    let early = { duration: '30', slot_day: inDays(7), slot_time: '16:15' }
    assert.deepEqual((await answerOf(await ask(jakub, path, early))).dates[0]?.busy, [])
    await vote(await signedIn(EVA), key, ['yes', 'yes'])
    let { dates } = await answerOf(await ask(jakub, path, early))
    assert.deepEqual(dates[0]?.busy, [EVA.email, KAREL])
  })

  it('answers only its organiser, only while it votes', async () => {
    let { jakub, key, path } = await meeting()
    assertRefused(await ask(await signedIn(EVA), path), 403)
    assertRefused(await ask(await guestBrowser(key), path), 401)
    assertRefused(await ask(testApp.browser(), path), 401)
    assertRefused(await ask(jakub, routes.meetings.availability.href({ key: 'neni' })), 404)

    testApp.calendar.forgetBusyCalls()
    assertRefused(await jakub.post(path, asked()), 403)
    await setState(key, 'cancelled')
    assertRefused(await ask(jakub, path), 409)

    // Jakub still may organise, but this meeting is now Eva's.
    await setState(key, 'voting')
    await write(sql`UPDATE meetings SET organiser_email = ${EVA.email} WHERE key = ${key}`)
    assertRefused(await ask(jakub, path), 403)
  })
})
