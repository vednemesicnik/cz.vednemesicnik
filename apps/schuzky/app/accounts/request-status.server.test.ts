import { createHmac } from 'node:crypto'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { neverAnswer } from '@vednemesicnik/server-kit/never-answer.ts'
import { describe, it, type TestContext } from 'remix/test'

import { createRequestStatus, STATUS_PAUSE, type RequestStatus } from './request-status.server.ts'

const EMAIL = 'ondra.cerny@external.test'
const ORIGIN = 'https://zadosti.vednemesicnik.test'
const SECRET = 'fictional-status-secret-of-the-suite'
const START = Temporal.Instant.from('2026-12-13T10:00:00Z')
const UNAVAILABLE: RequestStatus = { kind: 'unavailable' }

type Answer = (init: RequestInit) => Promise<Response>

/** The client over `answer`, with a clock the test moves, and all it sent, logged and reported. */
function clientOf(testContext: TestContext, answer: Answer) {
  let sent: { init: RequestInit; url: string }[] = []
  let logged: string[] = []
  let reported: string[] = []
  let time = START
  let current = answer
  testContext.mock.method(console, 'error', (...parts: unknown[]) => {
    logged.push(parts.map(String).join(' '))
  })
  return {
    ask: createRequestStatus({
      fetch: async (input, init = {}) => {
        sent.push({ init, url: String(input) })
        return current(init)
      },
      now: () => time,
      origin: ORIGIN,
      reportError: (error, area) => {
        let cause = error instanceof Error ? `${error.message} ${String(error.cause)}` : ''
        reported.push(`${area}: ${cause}`)
      },
      secret: SECRET,
      timeoutMs: 20,
    }),
    answerWith(next: Answer) {
      current = next
    },
    logged,
    pass(duration: Temporal.Duration) {
      time = time.add(duration)
    },
    reported,
    sent,
  }
}

let json =
  (body: unknown, status = 200): Answer =>
  async () =>
    Response.json(body, { status })

describe('createRequestStatus', () => {
  it('signs the address in the body and names it nowhere else', async (testContext) => {
    let client = clientOf(testContext, json({ ok: true, pending: false }))
    await client.ask(EMAIL)

    let [{ init, url } = { init: {} as RequestInit, url: '' }] = client.sent
    assert.equal(url, `${ORIGIN}/api/v1/requests/status`)
    assert.equal(init.method, 'POST')
    assert.equal(init.redirect, 'manual')
    assert.equal(new Headers(init.headers).get('Content-Type'), 'application/json')

    let envelope = JSON.parse(String(init.body)) as Record<string, unknown>
    let timestamp = START.epochMilliseconds / 1000
    let payload = JSON.stringify({ email: EMAIL })
    assert.deepEqual(envelope, {
      payload,
      signature: createHmac('sha256', SECRET).update(`${timestamp}.${payload}`).digest('hex'),
      timestamp,
    })
  })

  it('tells a request that waits, and since when, from none', async (testContext) => {
    let client = clientOf(testContext, json({ ok: true, pending: true, since: '2026-11-23' }))
    let waiting = await client.ask(EMAIL)
    assert.equal(waiting.kind === 'pending' ? waiting.since.toString() : '', '2026-11-23')

    client.answerWith(json({ ok: true, pending: false }))
    assert.deepEqual(await client.ask(EMAIL), { kind: 'none' })
  })

  let quiet: Record<string, Answer> = {
    'a body that never ends': async ({ signal }) =>
      new Response(
        new ReadableStream({
          start(controller) {
            neverAnswer(signal).catch((reason: unknown) => controller.error(reason))
          },
        }),
      ),
    'a network error': async () => {
      throw new TypeError(`connection refused while asking about ${EMAIL}`)
    },
    'a server error': json({ error: 'internal', ok: false }, 503),
    'no answer': ({ signal }) => neverAnswer(signal),
  }
  let reported: Record<string, Answer> = {
    'a day that does not exist': json({ ok: true, pending: true, since: '2026-02-30' }),
    'a moment in place of a day': json({ ok: true, pending: true, since: '2026-11-23T10:00:00Z' }),
    'a redirect': async () => new Response(null, { headers: { Location: ORIGIN }, status: 302 }),
    'a refused payload': json({ error: 'invalid_payload', ok: false }, 400),
    'a refused signature': json({ error: 'invalid_signature', ok: false }, 401),
    'no day': json({ ok: true, pending: true }),
    'more than it reads': async () => new Response(' '.repeat(5000)),
    'not JSON': async () => new Response(`<p>${EMAIL}</p>`),
    'ok missing': json({ pending: false }),
  }

  for (let [isReported, answers] of [
    [false, quiet],
    [true, reported],
  ] as const) {
    for (let [name, answer] of Object.entries(answers)) {
      it(`does not know after ${name}, ${isReported ? 'reports it' : 'only logs it'}, without the address`, async (testContext) => {
        let client = clientOf(testContext, answer)

        assert.deepEqual(await client.ask(EMAIL), UNAVAILABLE)
        /* Node's own warnings come through the same console. */
        assert.equal(client.logged.filter((line) => line.startsWith('[accounts]')).length, 1)
        assert.equal(client.reported.length, isReported ? 1 : 0)
        assert.ok(![...client.logged, ...client.reported].join().includes(EMAIL))
      })
    }
  }

  it('asks nobody for a minute after a failure, and then asks again', async (testContext) => {
    let client = clientOf(testContext, json({}, 503))
    await client.ask(EMAIL)
    client.answerWith(json({ ok: true, pending: false }))

    client.pass(STATUS_PAUSE.subtract({ seconds: 1 }))
    assert.deepEqual(await client.ask('klara.benesova@external.test'), UNAVAILABLE)
    assert.equal(client.sent.length, 1)

    client.pass(Temporal.Duration.from({ seconds: 1 }))
    assert.deepEqual(await client.ask(EMAIL), { kind: 'none' })
    assert.equal(client.sent.length, 2)
  })

  it('says one failure of several pages at once only once', async (testContext) => {
    let client = clientOf(testContext, json({ error: 'invalid_signature', ok: false }, 401))
    await Promise.all([client.ask(EMAIL), client.ask(EMAIL), client.ask(EMAIL)])

    assert.equal(client.sent.length, 3)
    assert.equal(client.logged.filter((line) => line.startsWith('[accounts]')).length, 1)
    assert.equal(client.reported.length, 1)
  })
})
