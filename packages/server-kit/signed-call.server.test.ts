import * as assert from './assert.ts'
import { describe, it } from 'remix/test'

import { neverAnswer } from './never-answer.ts'
import { callSigned } from './signed-call.server.ts'
import { verifyEnvelope } from './signed-envelope.server.ts'

const AT = Temporal.Instant.from('2026-12-22T13:05:00Z')
const SECRET = 'fictional-secret-of-the-signed-call-suite'
const URL_ASKED = 'https://publikace.vednemesicnik.test/api/v1/question'

/** Calls over `answer`, with all that was sent. */
async function call(answer: (init: RequestInit) => Promise<Response> | Response) {
  let sent: { init: RequestInit; url: string }[] = []
  let outcome = await callSigned({
    answerByteLimit: 20,
    at: AT,
    fetch: async (input, init = {}) => {
      sent.push({ init, url: String(input) })
      return answer(init)
    },
    payload: { email: 'jan.kovar@external.test' },
    secret: SECRET,
    timeoutMs: 20,
    url: URL_ASKED,
  })
  return { outcome, sent }
}

describe('callSigned', () => {
  it('signs the payload in the body, says it nowhere else and follows no redirect', async () => {
    let { outcome, sent } = await call(() => new Response('{"ok":true}'))
    assert.deepEqual(outcome, { kind: 'answered', text: '{"ok":true}' })
    assert.equal(sent.length, 1)
    let { init, url } = sent[0]!
    assert.equal(url, URL_ASKED)
    assert.equal(init.method, 'POST')
    assert.equal(init.redirect, 'manual')
    assert.equal(new Headers(init.headers).get('Content-Type'), 'application/json')
    let envelope = verifyEnvelope(String(init.body), [{ name: 'caller', secret: SECRET }], AT)
    assert.deepEqual(envelope, {
      caller: 'caller',
      ok: true,
      payload: '{"email":"jan.kovar@external.test"}',
    })
  })

  it('tells a refusal by its status, a redirect too', async () => {
    for (let status of [302, 401, 503]) {
      let { outcome } = await call(() => new Response(null, { status }))
      assert.deepEqual(outcome, { kind: 'refused', status })
    }
  })

  it('reads no answer longer than the limit', async () => {
    let { outcome } = await call(() => new Response('a'.repeat(21)))
    assert.deepEqual(outcome, { kind: 'too_long' })
  })

  it('takes a lost connection, silence and a body that never ends for no answer', async () => {
    let silences: ((init: RequestInit) => Promise<Response> | Response)[] = [
      () => Promise.reject(new TypeError('fetch failed')),
      ({ signal }) => neverAnswer(signal),
      ({ signal }) =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('{'))
              neverAnswer(signal).catch((reason: unknown) => controller.error(reason))
            },
          }),
        ),
    ]
    for (let silence of silences) {
      assert.deepEqual((await call(silence)).outcome, { kind: 'unanswered' })
    }
  })
})
