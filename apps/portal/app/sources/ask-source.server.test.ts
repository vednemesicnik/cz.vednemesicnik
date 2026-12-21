import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { verifyEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { describe, it } from 'remix/test'

import { ANSWER_BYTE_LIMIT } from './answer.ts'
import { createAskSource, WAITING_PATH } from './ask-source.server.ts'
import type { Source } from './catalogue.ts'

const EVA = 'eva.mala@vednemesicnik.test'
const ORIGIN = 'https://zdroj.vednemesicnik.test'
const SECRET = 'tajemstvi-zdroje-nejmene-32-znaku-dlouhe'
const AT = Temporal.Instant.from('2026-12-17T09:00:00Z')
const SOURCE: Source = {
  freshFor: Temporal.Duration.from({ seconds: 30 }),
  isSlow: false,
  kinds: { requests: { group: 'waiting', title: 'Žádosti' } },
  label: 'Zdroj',
  name: 'zdroj',
}

/** A source answering `answer` to every question, and what it was sent and reported. */
function asking(answer: () => Response | Promise<Response>) {
  let requests: Request[] = []
  let reports: string[] = []
  let ask = createAskSource({
    endpoint: { origin: ORIGIN, secret: SECRET, source: SOURCE, url: `${ORIGIN}/portal` },
    fetch: async (input, init) => {
      requests.push(new Request(input, init))
      return answer()
    },
    now: () => AT,
    reportError: (error) => reports.push((error as Error).message),
  })
  return { ask, reports, requests }
}

describe('asking a source', () => {
  it('sends the address in a body signed with the source’s secret, and reads the cards', async () => {
    let card = { count: 2, href: `${ORIGIN}/a`, kind: 'requests' }
    let source = asking(() => Response.json({ cards: [card] }))
    let outcome = await source.ask(EVA)
    assert.equal(outcome.kind, 'answer')
    let [request] = source.requests
    assert.equal(request?.url, `${ORIGIN}/portal${WAITING_PATH}`)
    assert.equal(request?.method, 'POST')
    assert.equal(request?.redirect, 'manual')
    let envelope = verifyEnvelope(
      (await request?.text()) ?? '',
      [{ name: 'portal', secret: SECRET }],
      AT,
    )
    assert.ok(envelope.ok)
    assert.deepEqual(JSON.parse(envelope.payload), { email: EVA })
  })

  it('takes a network failure or a server error as no answer, logged and not reported', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    let down = asking(() => Promise.reject(new TypeError('fetch failed')))
    assert.deepEqual(await down.ask(EVA), { isTransport: true, kind: 'failed' })
    let broken = asking(() => new Response('', { status: 503 }))
    assert.deepEqual(await broken.ask(EVA), { isTransport: true, kind: 'failed' })
    assert.deepEqual([...down.reports, ...broken.reports], [])
    assert.equal(logged.mock.callCount(), 2)
    assert.doesNotMatch(String(logged.mock.calls.map((call) => call.arguments)), /eva\.mala/)
  })

  it('reports a refusal, once a minute', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let source = asking(() => Response.json({ error: 'invalid_signature' }, { status: 401 }))
    assert.deepEqual(await source.ask(EVA), { isTransport: true, kind: 'failed' })
    await source.ask(EVA)
    assert.deepEqual(source.reports, ['zdroj answered with HTTP 401'])
  })

  it('reports a redirect as a refusal, never following it', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let source = asking(
      () => new Response(null, { headers: { Location: `${ORIGIN}/sign-in` }, status: 302 }),
    )
    assert.deepEqual(await source.ask(EVA), { isTransport: true, kind: 'failed' })
    assert.deepEqual(source.reports, ['zdroj answered with HTTP 302'])
  })

  it('reports an answer too long or outside the contract, which fails the address alone', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let long = asking(() => new Response('x'.repeat(ANSWER_BYTE_LIMIT + 1)))
    assert.deepEqual(await long.ask(EVA), { isTransport: false, kind: 'failed' })
    let wrong = asking(() => Response.json({ items: [] }))
    assert.deepEqual(await wrong.ask(EVA), { isTransport: false, kind: 'failed' })
    assert.deepEqual(
      [...long.reports, ...wrong.reports],
      [
        `zdroj answered more than ${ANSWER_BYTE_LIMIT} bytes`,
        'zdroj answered outside the contract: no list of cards',
      ],
    )
  })

  it('reports a card left out by its field, and shows the rest', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let source = asking(() =>
      Response.json({
        cards: [
          { count: 1, href: `${ORIGIN}/a`, kind: 'requests' },
          { count: 1, href: 'https://jinam.external.test/', kind: 'requests' },
        ],
      }),
    )
    let outcome = await source.ask(EVA)
    assert.equal(outcome.kind === 'answer' ? outcome.cards.length : -1, 1)
    assert.deepEqual(source.reports, ['zdroj: a card was left out for its href'])
  })
})
