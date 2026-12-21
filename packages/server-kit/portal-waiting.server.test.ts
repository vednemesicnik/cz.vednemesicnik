import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import {
  answerPortalWaiting,
  type PortalAnswer,
  portalCallers,
  WAITING_BODY_LIMIT,
} from './portal-waiting.server.ts'
import { type EnvelopeCaller, signEnvelope } from './signed-envelope.server.ts'

const AT = Temporal.Instant.from('2026-12-19T10:00:00Z')
const SECRET = 'portal-secret-of-at-least-thirty-two-characters'
const PORTAL: EnvelopeCaller = { name: 'portal', secret: SECRET }
const MARIE = 'marie.horakova@vednemesicnik.test'
const CARD = { count: 2, href: 'https://app.vednemesicnik.test/work', kind: 'requests' }

function post(body: string): Request {
  return new Request('https://app.vednemesicnik.test/api/v1/portal/waiting', {
    body,
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  })
}

function signed(email: unknown, options: { at?: Temporal.Instant; secret?: string } = {}): string {
  let at = options.at ?? AT
  let envelope = signEnvelope(
    options.secret ?? SECRET,
    JSON.stringify({ email }),
    Math.floor(at.epochMilliseconds / 1000),
  )
  return JSON.stringify(envelope)
}

/** Answers with `CARD` for Marie and nothing for anybody else, and records whom it was asked. */
function answerer() {
  let asked: string[] = []
  return {
    asked,
    async answer(email: string): Promise<PortalAnswer> {
      asked.push(email)
      return email === MARIE
        ? { cards: [CARD], outcome: 'the requests' }
        : { cards: [], outcome: 'nothing, not-administrator' }
    },
  }
}

function ask(body: string, callers: readonly EnvelopeCaller[] = [PORTAL]) {
  let app = answerer()
  let response = answerPortalWaiting(post(body), {
    answer: app.answer,
    callers,
    now: () => AT,
  })
  return { asked: app.asked, response }
}

describe('Portál’s question of what waits (answerPortalWaiting)', () => {
  it('does not exist without a caller', async () => {
    let { asked, response } = ask(signed(MARIE), [])
    assert.equal((await response).status, 404)
    assert.deepEqual(asked, [])
  })

  it('answers the app’s cards for the address, trimmed and lower-cased, never stored', async () => {
    let { asked, response } = ask(signed(' Marie.Horakova@VedneMesicnik.test '))
    let answered = await response
    assert.equal(answered.status, 200)
    assert.equal(answered.headers.get('Cache-Control'), 'no-store')
    assert.equal(answered.headers.getSetCookie().length, 0)
    assert.deepEqual(await answered.json(), { cards: [CARD] })
    assert.deepEqual(asked, [MARIE])
  })

  it('refuses a wrong secret, an old signature and a body that is no envelope', async () => {
    let wrong = await ask(signed(MARIE, { secret: 'another-secret-of-at-least-thirty-two-chars' }))
      .response
    assert.equal(wrong.status, 401)
    assert.deepEqual(await wrong.json(), { error: 'invalid_signature' })
    assert.equal(wrong.headers.get('Cache-Control'), 'no-store')
    let old = await ask(signed(MARIE, { at: AT.subtract({ minutes: 6 }) })).response
    assert.equal(old.status, 401)
    assert.equal((await ask('not json').response).status, 401)
    assert.equal((await ask('{}').response).status, 401)
  })

  it('refuses a body over the limit and a payload without an address, asking the app nothing', async () => {
    for (let [body, status] of [
      ['x'.repeat(WAITING_BODY_LIMIT + 1), 413],
      [signed(42), 400],
      [signed('no address'), 400],
    ] as const) {
      let { asked, response } = ask(body)
      assert.equal((await response).status, status)
      assert.deepEqual(asked, [])
    }
  })

  it('logs the caller and the outcome, never the address', async (testContext) => {
    let lines: string[] = []
    testContext.mock.method(console, 'log', (line: unknown) => {
      lines.push(String(line))
    })
    await ask(signed(MARIE)).response
    await ask(signed('eva.mala@vednemesicnik.test')).response
    await ask(signed('no address')).response
    await ask(signed(MARIE, { secret: 'another-secret-of-at-least-thirty-two-chars' })).response
    assert.deepEqual(lines, [
      '[portal] portal: the requests',
      '[portal] portal: nothing, not-administrator',
      '[portal] portal: refused, invalid_payload',
      '[portal] refused: invalid_signature',
    ])
  })
})

describe('Portál as the caller (portalCallers)', () => {
  it('is Portál by SOURCE_SECRET_PORTAL, and nobody while it is unset or empty', () => {
    assert.deepEqual(portalCallers({ SOURCE_SECRET_PORTAL: SECRET }), [PORTAL])
    assert.deepEqual(portalCallers({}), [])
    assert.deepEqual(portalCallers({ SOURCE_SECRET_PORTAL: '' }), [])
  })

  it('refuses a secret shorter than 32 characters', () => {
    assert.throws(() => portalCallers({ SOURCE_SECRET_PORTAL: 'short' }), /SOURCE_SECRET_PORTAL/)
  })
})
