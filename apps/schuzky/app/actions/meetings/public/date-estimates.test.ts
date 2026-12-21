import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it, type TestContext } from 'remix/test'

import type { AvailabilityAnswer } from '../../../domain/public/date-availability.ts'
import { createDateEstimates, type EstimateDate } from './date-estimates.ts'

const DELAYS = { rest: 10, retry: 60 }
const FIRST: EstimateDate = { day: '2026-12-20', time: '18:00' }
const SECOND: EstimateDate = { day: '2026-12-27', time: '18:00' }

type Reply = (asked: EstimateDate[]) => Promise<Response> | Response

/** Everybody free at whatever is asked about. */
function free(count: number, isSilent = false): Reply {
  return (asked) => {
    let dates = asked.map((date) => ({ ...date, busy: [], free: count, unknown: 0 }))
    return Response.json({ dates, isSilent } satisfies AvailabilityAnswer)
  }
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

/** Estimates whose app gives `replies` in turn, the last one ever after. */
function asking(testContext: TestContext, replies: Reply[], delays = DELAYS) {
  let turn = 0
  let questions: string[] = []
  testContext.mock.method(globalThis, 'fetch', async (_href: unknown, init?: RequestInit) => {
    let body = new URLSearchParams(String(init?.body))
    let days = body.getAll('slot_day')
    let times = body.getAll('slot_time')
    questions.push(`${body.get('invitee')}: ${days.join(' ')}`)
    return replies[Math.min(turn++, replies.length - 1)]!(
      days.map((day, index) => ({ day, time: times[index]! })),
    )
  })
  let end = new AbortController()
  let changes: string[] = []
  let estimates = createDateEstimates({
    delays,
    href: '/new/availability',
    onAnswer: (changed) => changes.push(changed.map((date) => date.day).join(' ')),
    signal: end.signal,
  })
  let freeAt = (date: EstimateDate) => {
    let estimate = estimates.of(date)
    return estimate.status === 'known' ? estimate.said?.free : estimate.status
  }
  return { changes, end, estimates, freeAt, questions }
}

describe('createDateEstimates', () => {
  it('asks once the form rests, about what it holds then', async (testContext) => {
    let { changes, estimates, freeAt, questions } = asking(testContext, [free(3)])
    estimates.ask('invitee=a', [FIRST])
    estimates.ask('invitee=b', [FIRST])
    assert.equal(freeAt(FIRST), 'waiting')
    await pause(50)
    assert.deepEqual(questions, ['b: 2026-12-20'])
    assert.deepEqual(changes, ['2026-12-20'])
    assert.equal(freeAt(FIRST), 3)
  })

  it('asks about a new date alone and keeps the numbers of the others', async (testContext) => {
    let { estimates, freeAt, questions } = asking(testContext, [free(3), free(5)])
    estimates.ask('invitee=a', [FIRST])
    await pause(50)
    estimates.ask('invitee=a', [FIRST, SECOND])
    assert.equal(freeAt(FIRST), 3)
    assert.equal(freeAt(SECOND), 'waiting')
    await pause(50)
    assert.equal(freeAt(SECOND), 5)
    estimates.ask('invitee=a', [SECOND])
    estimates.ask('invitee=a', [SECOND, FIRST])
    await pause(50)
    assert.deepEqual(questions, ['a: 2026-12-20', 'a: 2026-12-27'])
  })

  it('forgets every number when the people or the length change', async (testContext) => {
    let { estimates, freeAt, questions } = asking(testContext, [free(3), free(4)])
    estimates.ask('invitee=a', [FIRST, SECOND])
    await pause(50)
    estimates.ask('invitee=b', [FIRST, SECOND])
    assert.equal(freeAt(FIRST), 'waiting')
    await pause(50)
    assert.equal(freeAt(FIRST), 4)
    estimates.ask('', [])
    assert.equal(freeAt(FIRST), 'waiting')
    await pause(50)
    assert.equal(questions.length, 2)
  })

  it('drops an older answer that comes after a newer question', async (testContext) => {
    let first = Promise.withResolvers<Response>()
    let { changes, estimates, freeAt } = asking(testContext, [() => first.promise, free(5)])
    estimates.ask('invitee=a', [FIRST])
    await pause(30)
    estimates.ask('invitee=b', [FIRST])
    await pause(50)
    first.resolve(await free(1)([FIRST]))
    await pause(10)
    assert.deepEqual(changes, ['2026-12-20'])
    assert.equal(freeAt(FIRST), 5)
  })

  it('asks once more by itself when a calendar did not answer, keeping the numbers', async (testContext) => {
    let { changes, estimates, freeAt, questions } = asking(testContext, [free(0, true)])
    estimates.ask('invitee=a', [FIRST])
    await pause(40)
    assert.equal(freeAt(FIRST), 0)
    await pause(200)
    assert.deepEqual(questions, ['a: 2026-12-20', 'a: 2026-12-20'])
    assert.deepEqual(changes, ['2026-12-20', ''])
  })

  it('asks about it again with the next date', async (testContext) => {
    let { estimates, freeAt, questions } = asking(testContext, [
      free(0, true),
      free(0, true),
      free(6),
    ])
    estimates.ask('invitee=a', [FIRST])
    await pause(150)
    estimates.ask('invitee=a', [FIRST, SECOND])
    assert.equal(freeAt(FIRST), 0)
    await pause(50)
    assert.equal(questions.at(-1), 'a: 2026-12-20 2026-12-27')
    assert.equal(freeAt(FIRST), 6)
  })

  it('asks again about a date the form left before its retry and came back to', async (testContext) => {
    let { estimates, freeAt, questions } = asking(testContext, [free(0, true), free(5), free(6)])
    estimates.ask('invitee=a', [FIRST])
    await pause(30)
    estimates.ask('invitee=a', [SECOND])
    await pause(100)
    estimates.ask('invitee=a', [FIRST])
    await pause(50)
    assert.deepEqual(questions, ['a: 2026-12-20', 'a: 2026-12-27', 'a: 2026-12-20'])
    assert.equal(freeAt(FIRST), 6)
  })

  it('asks about each date again its own while after its own answer', async (testContext) => {
    let { estimates, questions } = asking(testContext, [free(0, true)], { rest: 10, retry: 300 })
    estimates.ask('invitee=a', [FIRST])
    await pause(200)
    estimates.ask('invitee=a', [FIRST, SECOND])
    await pause(200)
    assert.deepEqual(questions, ['a: 2026-12-20', 'a: 2026-12-27', 'a: 2026-12-20'])
    await pause(250)
    assert.deepEqual(questions.slice(3), ['a: 2026-12-27'])
  })

  it('says that the app did not answer, until it does', async (testContext) => {
    let { changes, estimates, freeAt } = asking(testContext, [
      () => Promise.reject(new TypeError('offline')),
      free(2),
    ])
    estimates.ask('invitee=a', [FIRST])
    await pause(40)
    assert.equal(freeAt(FIRST), 'failed')
    await pause(100)
    assert.equal(freeAt(FIRST), 2)
    assert.deepEqual(changes, ['2026-12-20', '2026-12-20'])
  })

  it('stops for good when it may not ask', async (testContext) => {
    let { estimates, freeAt, questions } = asking(testContext, [
      () => new Response('Unauthorized', { status: 401 }),
    ])
    estimates.ask('invitee=a', [FIRST])
    await pause(40)
    estimates.ask('invitee=b', [FIRST, SECOND])
    await pause(120)
    assert.equal(freeAt(SECOND), 'failed')
    assert.equal(questions.length, 1)
  })

  it('sends nothing once the form is gone', async (testContext) => {
    let { end, estimates, questions } = asking(testContext, [free(3)])
    estimates.ask('invitee=a', [FIRST])
    end.abort()
    await pause(40)
    assert.deepEqual(questions, [])
  })
})
