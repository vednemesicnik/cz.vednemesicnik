import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'

import { type StatusCaller, verifyEnvelope } from './signed-envelope.server.ts'

const AT = Temporal.Instant.from('2026-12-03T21:00:00Z')
const NOW = AT.epochMilliseconds / 1000

const SCHUZKY: StatusCaller = { name: 'schuzky', secret: 'schuzky-secret-of-at-least-32-chars' }
const UKOLY: StatusCaller = { name: 'ukoly', secret: 'ukoly-secret-of-at-least-32-chars!!' }

const PAYLOAD = JSON.stringify({ email: 'petr.maly@external.test' })

function signed(secret: string, timestamp = NOW, payload = PAYLOAD): string {
  return JSON.stringify(signEnvelope(secret, payload, timestamp))
}

describe('a signed envelope', () => {
  it('names the caller whose secret signed it, with the payload as signed', () => {
    assert.deepEqual(verifyEnvelope(signed(UKOLY.secret), [SCHUZKY, UKOLY], AT), {
      caller: 'ukoly',
      ok: true,
      payload: PAYLOAD,
    })
  })

  it('is refused under a wrong or unknown secret, or with nobody configured', () => {
    assert.deepEqual(verifyEnvelope(signed('another-secret-nobody-was-given!!'), [SCHUZKY], AT), {
      ok: false,
    })
    assert.deepEqual(verifyEnvelope(signed(UKOLY.secret), [SCHUZKY], AT), { ok: false })
    assert.deepEqual(verifyEnvelope(signed(SCHUZKY.secret), [], AT), { ok: false })
  })

  it('is refused when the payload was changed after signing', () => {
    let envelope = signEnvelope(SCHUZKY.secret, PAYLOAD, NOW)
    let changed = { ...envelope, payload: JSON.stringify({ email: 'eva@external.test' }) }
    assert.deepEqual(verifyEnvelope(JSON.stringify(changed), [SCHUZKY], AT), { ok: false })
  })

  it('is taken within five minutes either way and refused beyond them', () => {
    assert.equal(verifyEnvelope(signed(SCHUZKY.secret, NOW - 300), [SCHUZKY], AT).ok, true)
    assert.equal(verifyEnvelope(signed(SCHUZKY.secret, NOW + 300), [SCHUZKY], AT).ok, true)
    assert.equal(verifyEnvelope(signed(SCHUZKY.secret, NOW - 301), [SCHUZKY], AT).ok, false)
    assert.equal(verifyEnvelope(signed(SCHUZKY.secret, NOW + 301), [SCHUZKY], AT).ok, false)
  })

  it('is refused when it cannot be read', () => {
    let envelope = signEnvelope(SCHUZKY.secret, PAYLOAD, NOW)
    for (let body of [
      'not json',
      'null',
      '[]',
      JSON.stringify({ ...envelope, timestamp: String(NOW) }),
      JSON.stringify({ ...envelope, timestamp: NOW + 0.5 }),
      JSON.stringify({ ...envelope, payload: { email: 'petr.maly@external.test' } }),
      JSON.stringify({ ...envelope, signature: 'not hex at all' }),
      JSON.stringify({ ...envelope, signature: envelope.signature.slice(2) }),
    ]) {
      assert.deepEqual(verifyEnvelope(body, [SCHUZKY], AT), { ok: false }, body)
    }
  })
})
