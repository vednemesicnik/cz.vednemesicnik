import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { readSignedAddress } from './signed-address.server.ts'
import { type EnvelopeCaller, signEnvelope } from './signed-envelope.server.ts'

const AT = Temporal.Instant.from('2026-12-18T10:00:00Z')
const PORTAL: EnvelopeCaller = { name: 'portal', secret: 'portal-secret-of-at-least-32-chars!' }
const LIMIT = 4096

function request(body: string): Request {
  return new Request('http://127.0.0.1/api/v1/x', { body, method: 'POST' })
}

function signed(payload: string, secret = PORTAL.secret): string {
  return JSON.stringify(signEnvelope(secret, payload, AT.epochMilliseconds / 1000))
}

describe('a signed address', () => {
  it('names the caller and the address, trimmed and lower-cased', async () => {
    let body = signed(JSON.stringify({ email: ' Tomas.Dvorak@VedneMesicnik.test ' }))
    assert.deepEqual(await readSignedAddress(request(body), [PORTAL], AT, LIMIT), {
      caller: 'portal',
      email: 'tomas.dvorak@vednemesicnik.test',
      ok: true,
    })
  })

  it('refuses a body over the limit before it is verified', async () => {
    let answer = await readSignedAddress(request('x'.repeat(LIMIT + 1)), [PORTAL], AT, LIMIT)
    assert.deepEqual(answer, { caller: null, error: 'too_large', ok: false })
  })

  it('refuses a wrong signature without naming a caller', async () => {
    let body = signed(JSON.stringify({ email: 'eva.mala@vednemesicnik.test' }), 'x'.repeat(40))
    assert.deepEqual(await readSignedAddress(request(body), [PORTAL], AT, LIMIT), {
      caller: null,
      error: 'invalid_signature',
      ok: false,
    })
  })

  it('refuses a signed payload that is not one address, naming its caller', async () => {
    let unshaped = ['nobody', 'eva@external'].map((email) => JSON.stringify({ email }))
    for (let payload of ['42', '{}', 'not json', ...unshaped]) {
      assert.deepEqual(
        await readSignedAddress(request(signed(payload)), [PORTAL], AT, LIMIT),
        { caller: 'portal', error: 'invalid_payload', ok: false },
        payload,
      )
    }
  })
})
