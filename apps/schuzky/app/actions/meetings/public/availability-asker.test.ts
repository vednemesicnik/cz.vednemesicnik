import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it, type TestContext } from 'remix/test'

import type { AvailabilityAnswer } from '../../../domain/public/date-availability.ts'
import { createAvailabilityAsker, saidOf } from './availability-asker.ts'

const DELAYS = { rest: 10, retry: 40 }

function answer(free: number, isSilent = false): AvailabilityAnswer {
  return { dates: [{ busy: [], day: '2026-12-20', free, time: '18:00', unknown: 0 }], isSilent }
}

function question(invitee: string): URLSearchParams {
  return new URLSearchParams({ invitee })
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

/** An asker whose app gives `responses` in turn, the last one ever after. */
function asking(t: TestContext, responses: (() => Promise<Response> | Response)[]) {
  let turn = 0
  let sent = t.mock.method(globalThis, 'fetch', async () =>
    responses[Math.min(turn++, responses.length - 1)]!(),
  )
  let end = new AbortController()
  let seen: string[] = []
  let asker = createAvailabilityAsker({
    delays: DELAYS,
    href: '/new/availability',
    onChange: () => seen.push(asker.state.status),
    signal: end.signal,
  })
  let bodies = () => sent.mock.calls.map((call) => String(call.arguments[1]?.body))
  return { asker, bodies, end, seen }
}

describe('createAvailabilityAsker', () => {
  it('asks once the form rests, about what it holds then', async (t) => {
    let { asker, bodies, seen } = asking(t, [() => Response.json(answer(3))])
    asker.ask(question('a'))
    asker.ask(question('b'))
    assert.equal(asker.state.status, 'waiting')
    assert.deepEqual(bodies(), [])
    await pause(60)
    assert.deepEqual(bodies(), ['invitee=b'])
    assert.deepEqual(seen, ['answered'])
    assert.equal(saidOf(asker.state, { day: '2026-12-20', time: '18:00' })?.free, 3)
    assert.equal(saidOf(asker.state, { day: '2026-12-21', time: '18:00' }), undefined)
  })

  it('asks nothing again when the form returns to what was answered', async (t) => {
    let { asker, bodies } = asking(t, [() => Response.json(answer(3))])
    asker.ask(question('a'))
    await pause(30)
    asker.ask(question('a'))
    asker.ask(question('b'))
    asker.ask(question('a'))
    assert.equal(asker.state.status, 'answered')
    await pause(30)
    assert.deepEqual(bodies(), ['invitee=a'])
    asker.ask(null)
    assert.equal(asker.state.status, 'none')
  })

  it('drops an older answer that comes after a newer question', async (t) => {
    let first = Promise.withResolvers<Response>()
    let { asker, seen } = asking(t, [() => first.promise, () => Response.json(answer(5))])
    asker.ask(question('a'))
    await pause(30)
    asker.ask(question('b'))
    await pause(30)
    first.resolve(Response.json(answer(1)))
    await pause(10)
    assert.deepEqual(seen, ['answered'])
    assert.equal(saidOf(asker.state, { day: '2026-12-20', time: '18:00' })?.free, 5)
  })

  it('asks once more by itself when a calendar did not answer, keeping the numbers', async (t) => {
    let { asker, bodies, seen } = asking(t, [() => Response.json(answer(0, true))])
    asker.ask(question('a'))
    await pause(200)
    assert.deepEqual(bodies(), ['invitee=a', 'invitee=a'])
    assert.deepEqual(seen, ['answered', 'answered'])
  })

  it('asks once more when the app did not answer', async (t) => {
    let { asker, seen } = asking(t, [
      () => Promise.reject(new TypeError('offline')),
      () => Response.json(answer(2)),
    ])
    asker.ask(question('a'))
    await pause(120)
    assert.deepEqual(seen, ['failed', 'answered'])
  })

  it('stops for good when it may not ask', async (t) => {
    let { asker, bodies } = asking(t, [() => new Response('Unauthorized', { status: 401 })])
    asker.ask(question('a'))
    await pause(30)
    asker.ask(question('b'))
    await pause(80)
    assert.equal(asker.state.status, 'refused')
    assert.equal(bodies().length, 1)
  })

  it('sends nothing once the form is gone', async (t) => {
    let { asker, bodies, end } = asking(t, [() => Response.json(answer(3))])
    asker.ask(question('a'))
    end.abort()
    await pause(30)
    assert.deepEqual(bodies(), [])
  })
})
