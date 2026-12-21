import { inspect } from 'node:util'

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { pragueInstant } from '../domain/time.ts'
import type { BusyQuery, BusyResult } from './calendar.server.ts'
import { createFakeCalendar } from './fake-calendar.server.ts'
import { createFreeBusy, type FreeBusyLimits, type Period } from './free-busy.server.ts'

const EVA = 'eva.mala@vednemesicnik.test'
const JAKUB = 'jakub.novak@vednemesicnik.test'

const MINUTE = 60_000

/* A page waits long enough for a calendar that answers at once, and no timer ends a test's wait. */
const LIMITS: FreeBusyLimits = { answer: 1_000, call: 5_000, failure: MINUTE, kept: 10 * MINUTE }

function at(text: string): Temporal.Instant {
  return pragueInstant(Temporal.PlainDateTime.from(text))
}

function period(start: string, end: string): Period {
  return { end: at(end), start: at(start) }
}

const DECEMBER = period('2026-12-09T18:00', '2026-12-09T19:30')

/** A clock the test moves, and the reader over `calendar` on it. */
function start(
  calendar: Parameters<typeof createFreeBusy>[0]['calendar'],
  {
    limits = {},
    today = '2026-12-01T10:00',
  }: { limits?: Partial<FreeBusyLimits>; today?: string } = {},
) {
  let current = at(today)
  let reported: string[] = []
  return {
    freeBusy: createFreeBusy({
      calendar,
      limits: { ...LIMITS, ...limits },
      now: () => current,
      reportError: (error, area) => reported.push(`${area}: ${(error as Error).stack}`),
    }),
    later(milliseconds: number) {
      current = current.add({ milliseconds })
    },
    reported,
  }
}

/** A calendar whose every call waits for the test to answer it. */
function createHeldCalendar() {
  let calls: { answer(result: BusyResult): void; query: BusyQuery }[] = []
  return {
    busy(query: BusyQuery) {
      let { promise, resolve } = Promise.withResolvers<BusyResult>()
      calls.push({ answer: resolve, query })
      return promise
    },
    calls,
  }
}

function people(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `clen.${index}@vednemesicnik.test`)
}

describe('createFreeBusy', () => {
  it('says who is busy, who is free and whose calendar is not known', async () => {
    let fake = createFakeCalendar()
    fake.addBusy(EVA, {
      end: Temporal.PlainDateTime.from('2026-12-09T20:00'),
      start: Temporal.PlainDateTime.from('2026-12-09T19:00'),
    })
    fake.share('marie.horakova@vednemesicnik.test', false)
    let { freeBusy } = start(fake.calendar)

    let answer = await freeBusy.at(
      [EVA, JAKUB, 'marie.horakova@vednemesicnik.test'],
      [DECEMBER, period('2026-12-10T18:00', '2026-12-10T19:30')],
    )

    assert.deepEqual(
      [...answer.availability],
      [
        [EVA, ['busy', 'free']],
        [JAKUB, ['free', 'free']],
        ['marie.horakova@vednemesicnik.test', ['unknown', 'unknown']],
      ],
    )
    assert.deepEqual([...answer.silent], [])
  })

  it('takes an address missing from the answer as unknown', async () => {
    let { freeBusy } = start({ busy: async () => ({ calendars: new Map(), status: 'ok' }) })
    let { availability } = await freeBusy.at([EVA], [DECEMBER])
    assert.deepEqual(availability.get(EVA), ['unknown'])
  })

  it('asks again in a minute when one calendar of an answer was silent', async () => {
    let calls = 0
    let { freeBusy, later } = start({
      async busy() {
        calls += 1
        return {
          calendars: new Map([
            [EVA, calls === 1 ? 'silent' : []],
            [JAKUB, []],
          ]),
          status: 'ok',
        }
      },
    })
    let first = await freeBusy.at([EVA, JAKUB], [DECEMBER])
    assert.deepEqual([...first.silent], [EVA])
    assert.deepEqual(first.availability.get(EVA), ['unknown'])
    assert.deepEqual(first.availability.get(JAKUB), ['free'])

    later(MINUTE)
    let second = await freeBusy.at([EVA, JAKUB], [DECEMBER])
    assert.equal(calls, 2)
    assert.deepEqual([...second.silent], [])
    assert.deepEqual(second.availability.get(EVA), ['free'])
  })

  it('does not count a time that only touches', async () => {
    let fake = createFakeCalendar()
    fake.addBusy(EVA, {
      end: Temporal.PlainDateTime.from('2026-12-09T19:00'),
      start: Temporal.PlainDateTime.from('2026-12-09T18:00'),
    })
    let { freeBusy } = start(fake.calendar)
    let { availability } = await freeBusy.at(
      [EVA],
      [
        period('2026-12-09T19:00', '2026-12-09T20:00'),
        period('2026-12-09T17:00', '2026-12-09T18:00'),
        period('2026-12-09T18:59', '2026-12-09T20:00'),
      ],
    )
    assert.deepEqual(availability.get(EVA), ['free', 'free', 'busy'])
  })

  it('asks for whole Prague months, the current one from today on', async () => {
    let fake = createFakeCalendar()
    let { freeBusy } = start(fake.calendar)
    await freeBusy.at([EVA], [DECEMBER, period('2027-03-30T18:00', '2027-03-30T19:30')])

    // March 2027 starts in winter time and ends in summer time.
    assert.deepEqual(
      fake.busyCalls.map(({ from, to }) => [from.toString(), to.toString()]),
      [
        ['2026-11-30T23:00:00Z', '2026-12-31T23:00:00Z'],
        ['2027-02-28T23:00:00Z', '2027-03-31T22:00:00Z'],
      ],
    )
  })

  it('reads both months of a meeting over midnight at a month’s end', async () => {
    let fake = createFakeCalendar()
    fake.addBusy(EVA, {
      end: Temporal.PlainDateTime.from('2027-01-01T02:00'),
      start: Temporal.PlainDateTime.from('2027-01-01T00:30'),
    })
    let { freeBusy } = start(fake.calendar)
    let { availability } = await freeBusy.at(
      [EVA, JAKUB],
      [
        period('2026-12-31T23:00', '2027-01-01T01:00'),
        // It ends as the year does, so January is not its month.
        period('2026-12-31T23:00', '2027-01-01T00:00'),
      ],
    )
    assert.deepEqual(availability.get(EVA), ['busy', 'free'])
    assert.deepEqual(availability.get(JAKUB), ['free', 'free'])
    assert.equal(fake.busyCalls.length, 2)
  })

  it('keeps a month’s answer for ten minutes and asks again after', async () => {
    let fake = createFakeCalendar()
    let { freeBusy, later } = start(fake.calendar)
    await freeBusy.at([EVA], [DECEMBER])
    later(9 * MINUTE)
    await freeBusy.at([EVA], [period('2026-12-20T09:00', '2026-12-20T12:00')])
    assert.equal(fake.busyCalls.length, 1)

    later(MINUTE)
    await freeBusy.at([EVA], [DECEMBER])
    assert.equal(fake.busyCalls.length, 2)
  })

  it('drops an answer by itself once its time is up', async () => {
    let fake = createFakeCalendar()
    // The clock stands, so only the timer can have removed it.
    let { freeBusy } = start(fake.calendar, { limits: { kept: 20 } })
    await freeBusy.at([EVA], [DECEMBER])
    await new Promise((resolve) => setTimeout(resolve, 60))
    await freeBusy.at([EVA], [DECEMBER])
    assert.equal(fake.busyCalls.length, 2)
  })

  it('asks only about the people it does not know yet', async () => {
    let fake = createFakeCalendar()
    let { freeBusy } = start(fake.calendar)
    await freeBusy.at([EVA], [DECEMBER])
    await freeBusy.at([JAKUB, EVA, JAKUB], [DECEMBER])
    assert.deepEqual(
      fake.busyCalls.map((call) => call.addresses),
      [[EVA], [JAKUB]],
    )
  })

  it('shares a call two questions need at once', async () => {
    let held = createHeldCalendar()
    let { freeBusy } = start(held)
    let both = [freeBusy.at([EVA], [DECEMBER]), freeBusy.at([EVA], [DECEMBER])]
    assert.equal(held.calls.length, 1)
    held.calls[0]?.answer({ calendars: new Map([[EVA, []]]), status: 'ok' })
    for (let { availability } of await Promise.all(both)) {
      assert.deepEqual(availability.get(EVA), ['free'])
    }
  })

  it('asks about sixty people in calls of fifty and ten, of which one may fail', async () => {
    let everybody = people(60)
    let calls: number[] = []
    let { freeBusy } = start({
      async busy({ addresses }) {
        calls.push(addresses.length)
        if (addresses.length === 10) return { status: 'unavailable' }
        return { calendars: new Map(addresses.map((address) => [address, []])), status: 'ok' }
      },
    })
    let { availability, silent } = await freeBusy.at(everybody, [DECEMBER])
    assert.deepEqual(calls, [50, 10])
    assert.deepEqual([...silent], everybody.slice(50))
    assert.deepEqual(
      everybody.map((address) => availability.get(address)?.[0]),
      [...Array<string>(50).fill('free'), ...Array<string>(10).fill('unknown')],
    )
  })

  it('does not ask again for a minute about people whose call failed, and does about others', async () => {
    let fake = createFakeCalendar()
    let { freeBusy, later } = start(fake.calendar)
    fake.setMode('unavailable')
    assert.deepEqual([...(await freeBusy.at([EVA], [DECEMBER])).silent], [EVA])
    fake.setMode('answers')

    let { availability, silent } = await freeBusy.at([EVA, JAKUB], [DECEMBER])
    assert.deepEqual(availability.get(EVA), ['unknown'])
    assert.deepEqual(availability.get(JAKUB), ['free'])
    assert.deepEqual([...silent], [EVA])

    later(MINUTE)
    assert.deepEqual((await freeBusy.at([EVA], [DECEMBER])).availability.get(EVA), ['free'])
  })

  it('answers without a calendar that is slow, at once the next time, and takes its late answer', async () => {
    let held = createHeldCalendar()
    let { freeBusy } = start(held, { limits: { answer: 20 } })
    let first = await freeBusy.at([EVA], [DECEMBER])
    assert.deepEqual(first.availability.get(EVA), ['unknown'])
    assert.deepEqual([...first.silent], [EVA])

    await freeBusy.at([EVA], [DECEMBER])
    assert.equal(held.calls.length, 1)

    held.calls[0]?.answer({ calendars: new Map([[EVA, [DECEMBER]]]), status: 'ok' })
    await Promise.resolve()
    let late = await freeBusy.at([EVA], [DECEMBER])
    assert.deepEqual(late.availability.get(EVA), ['busy'])
    assert.deepEqual([...late.silent], [])
    assert.equal(held.calls.length, 1)
  })

  it('gives up a call that never ends, and ignores what it says after', async () => {
    let held = createHeldCalendar()
    let { freeBusy } = start(held, { limits: { answer: 10, call: 30 } })
    await freeBusy.at([EVA], [DECEMBER])
    assert.equal(held.calls[0]?.query.signal.aborted, false)
    await new Promise((resolve) => setTimeout(resolve, 60))
    assert.equal(held.calls[0]?.query.signal.aborted, true)

    held.calls[0]?.answer({ calendars: new Map([[EVA, []]]), status: 'ok' })
    await Promise.resolve()
    assert.deepEqual((await freeBusy.at([EVA], [DECEMBER])).availability.get(EVA), ['unknown'])
  })

  it('takes a call that breaks as one that did not answer, and reports it', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    let broken = new SyntaxError(`Unexpected token in "${EVA}",\n"start":"2026-12-09T18:00"`)
    let { freeBusy, reported } = start({ busy: () => Promise.reject(broken) })
    assert.deepEqual([...(await freeBusy.at([EVA], [DECEMBER])).silent], [EVA])
    assert.equal(reported.length, 1)
    assert.match(reported[0]!, /^calendar: Error: A free\/busy call broke: SyntaxError\n +at /)
    // The message may quote an answer, so neither the log nor the report carries it.
    let said = [...reported, inspect(logged.mock.calls.map((call) => call.arguments))].join('\n')
    assert.ok(!said.includes(EVA))
    assert.ok(!said.includes('2026-12-09'))
  })

  it('reports nothing of a call it gave up itself', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    let isGivenUp = false
    let { freeBusy, reported } = start(
      {
        busy: ({ signal }) =>
          new Promise((_, reject) => {
            signal.addEventListener('abort', () => {
              isGivenUp = true
              reject(signal.reason)
            })
          }),
      },
      { limits: { answer: 1, call: 10 } },
    )
    assert.deepEqual([...(await freeBusy.at([EVA], [DECEMBER])).silent], [EVA])
    await new Promise((resolve) => setTimeout(resolve, 50))
    assert.ok(isGivenUp)
    assert.deepEqual(reported, [])
    assert.equal(logged.mock.calls.length, 0)
  })

  it('keeps what the other months say when one does not answer', async () => {
    let { freeBusy } = start({
      async busy({ addresses, from }) {
        if (from.epochMilliseconds > at('2026-12-31T00:00').epochMilliseconds) {
          return { status: 'unavailable' }
        }
        return { calendars: new Map(addresses.map((address) => [address, []])), status: 'ok' }
      },
    })
    let january = period('2027-01-06T18:00', '2027-01-06T19:30')
    let { availability, silent } = await freeBusy.at([EVA], [DECEMBER, january])
    assert.deepEqual(availability.get(EVA), ['free', 'unknown'])
    assert.deepEqual([...silent], [EVA])
  })

  it('reaches twelve months and asks about no day before today', async () => {
    let fake = createFakeCalendar()
    let { freeBusy } = start(fake.calendar)
    let monthly = Array.from({ length: 13 }, (_, index) => {
      let begins = DECEMBER.start.toZonedDateTimeISO('Europe/Prague').add({ months: index })
      return { end: begins.add({ hours: 1 }).toInstant(), start: begins.toInstant() }
    })
    let { availability, silent } = await freeBusy.at(
      [EVA],
      [...monthly, period('2026-11-30T18:00', '2026-11-30T19:00')],
    )
    assert.equal(fake.busyCalls.length, 12)
    assert.deepEqual(availability.get(EVA), [
      ...Array<string>(12).fill('free'),
      'unknown',
      'unknown',
    ])
    assert.deepEqual([...silent], [])
  })

  it('asks again once told to forget', async () => {
    let fake = createFakeCalendar()
    let { freeBusy } = start(fake.calendar)
    await freeBusy.at([EVA], [DECEMBER])
    freeBusy.forget()
    await freeBusy.at([EVA], [DECEMBER])
    assert.equal(fake.busyCalls.length, 2)
  })

  it('asks nobody when there is nobody or no time to ask about', async () => {
    let fake = createFakeCalendar()
    let { freeBusy } = start(fake.calendar)
    assert.equal((await freeBusy.at([], [DECEMBER])).availability.size, 0)
    assert.deepEqual((await freeBusy.at([EVA], [])).availability.get(EVA), [])
    assert.equal(fake.busyCalls.length, 0)
  })
})
