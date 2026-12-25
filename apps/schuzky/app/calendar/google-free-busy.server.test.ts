import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type {
  GoogleReply,
  GoogleRequest,
} from '@vednemesicnik/server-kit/google/google-call.server.ts'
import { createGoogleFreeBusy } from './google-free-busy.server.ts'

const EVA = 'eva.dvorakova@vednemesicnik.test'
const JAKUB = 'jakub.novak@vednemesicnik.test'
const GROUP = 'vybor@vednemesicnik.test'
const TIME = { end: '2026-12-10T18:30:00Z', start: '2026-12-10T17:00:00Z' }

function answered(code: number, body: unknown, reason: string | null = null): GoogleReply {
  let isBusy = code === 429
  return { body, code, isBusy, isOwnFault: false, location: null, reason, status: 'answered' }
}

function unread(reason: string) {
  return { busy: [], errors: [{ domain: 'global', reason }] }
}

function start(reply: GoogleReply) {
  let logged: { isOurs: boolean; problem: string }[] = []
  let sent: GoogleRequest[] = []
  let busy = createGoogleFreeBusy({
    async call(_what, request) {
      sent.push(request)
      return reply
    },
    logFailure: (problem, isOurs) => logged.push({ isOurs, problem }),
  })
  let ask = (addresses: string[]) =>
    busy({
      addresses,
      from: Temporal.Instant.from('2026-11-30T23:00:00Z'),
      signal: AbortSignal.timeout(1_000),
      to: Temporal.Instant.from('2026-12-31T23:00:00Z'),
    })
  return { ask, logged, sent }
}

describe('createGoogleFreeBusy', () => {
  it('asks Google to answer for every calendar of the query', async () => {
    let { ask, sent } = start(answered(200, { calendars: { [EVA]: { busy: [TIME] } } }))
    let answer = await ask([EVA])
    assert.deepEqual(sent[0]!.body, {
      calendarExpansionMax: 50,
      items: [{ id: EVA }],
      timeMax: '2026-12-31T23:00:00Z',
      timeMin: '2026-11-30T23:00:00Z',
    })
    if (answer.status !== 'ok') return assert.fail('an answer')
    let [time] = answer.calendars.get(EVA) ?? []
    assert.deepEqual(time, {
      end: Temporal.Instant.from(TIME.end),
      start: Temporal.Instant.from(TIME.start),
    })
  })

  it('tells a calendar that is not shared from one Google left out, and neither is free', async () => {
    let { ask, logged } = start(
      answered(200, {
        calendars: {
          [EVA]: unread('notFound'),
          [JAKUB]: unread('tooManyCalendarsRequested'),
          'petr.maly@vednemesicnik.test': { busy: [{ end: 'kdysi', start: TIME.start }] },
        },
      }),
    )
    let answer = await ask([EVA, JAKUB, 'petr.maly@vednemesicnik.test'])
    if (answer.status !== 'ok') return assert.fail('an answer')
    assert.deepEqual([...answer.calendars.values()], ['unknown', 'silent', 'silent'])
    assert.deepEqual(logged, [
      { isOurs: false, problem: 'Google left free/busy of 2 calendars out' },
    ])
  })

  it('leaves the members of a group out, and does not know the group', async () => {
    let { ask } = start(
      answered(200, {
        calendars: { [EVA]: { busy: [TIME] }, [JAKUB]: { busy: [] } },
        groups: { [GROUP]: { calendars: [EVA, JAKUB] } },
      }),
    )
    let answer = await ask([GROUP])
    if (answer.status !== 'ok') return assert.fail('an answer')
    assert.deepEqual([...answer.calendars], [[GROUP, 'unknown']])
  })

  it('finds an address Google wrote in lower case', async () => {
    let { ask } = start(answered(200, { calendars: { [EVA]: { busy: [] } } }))
    let answer = await ask(['Eva.Dvorakova@vednemesicnik.test'])
    if (answer.status !== 'ok') return assert.fail('an answer')
    assert.deepEqual([...answer.calendars.values()], [[]])
  })

  it('has no answer without a connection, and reports a query Google does not take', async () => {
    for (let reply of [
      { status: 'no-account' },
      { status: 'no-answer' },
      answered(503, null),
      answered(429, null, 'rateLimitExceeded'),
      answered(400, null, 'timeRangeTooLong'),
      answered(200, { kind: 'calendar#freeBusy' }),
    ] satisfies GoogleReply[]) {
      let { ask, logged } = start(reply)
      assert.deepEqual(await ask([EVA]), { status: 'unavailable' })
      let isReported = logged.some(({ isOurs }) => isOurs)
      assert.equal(isReported, reply.status === 'answered' && reply.code <= 400)
    }
  })
})
