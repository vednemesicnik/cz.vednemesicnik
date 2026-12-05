import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import {
  createSessionCookie,
  createSignedInUntilCookie,
  forgetSignInEnd,
  readSignInEnd,
} from './cookies.ts'

const ENVIRONMENT = { NODE_ENV: 'test', SESSION_SECRET: 'test-secret' }
const LIFETIME = Temporal.Duration.from({ hours: 24 })

describe('sign-in cookies', () => {
  it('go to every path of the app unless the app narrows them', async () => {
    let options = { lifetime: LIFETIME, prefix: 'app' }
    for (let cookie of [
      createSessionCookie(ENVIRONMENT, options),
      createSignedInUntilCookie(ENVIRONMENT, options),
    ]) {
      assert.match(await cookie.serialize('value'), /; Path=\/(;|$)/)
    }
  })

  it('go only under the path the app names', async () => {
    let options = { lifetime: LIFETIME, path: '/admin', prefix: 'app' }
    for (let cookie of [
      createSessionCookie(ENVIRONMENT, options),
      createSignedInUntilCookie(ENVIRONMENT, options),
    ]) {
      assert.match(await cookie.serialize('value'), /; Path=\/admin(;|$)/)
    }
  })
})

describe('the marker of a sign-in’s end', () => {
  let marker = createSignedInUntilCookie(ENVIRONMENT, { lifetime: LIFETIME, prefix: 'app' })
  let now = Temporal.Instant.from('2026-12-05T12:00:00Z')

  async function requestWith(until: string | null): Promise<Request> {
    if (until === null) return new Request('https://app.vednemesicnik.test/')
    let pair = (await marker.serialize(until)).split(';')[0] ?? ''
    return new Request('https://app.vednemesicnik.test/', { headers: { Cookie: pair } })
  }

  it('tells an expiry from a session that ended early and from no marker', async () => {
    assert.equal(await readSignInEnd(marker, await requestWith(null), now), 'none')
    assert.equal(
      await readSignInEnd(marker, await requestWith('2026-12-05T11:59:59.000Z'), now),
      'expired',
    )
    assert.equal(
      await readSignInEnd(marker, await requestWith('2026-12-05T12:00:00.000Z'), now),
      'expired',
    )
    assert.equal(
      await readSignInEnd(marker, await requestWith('2026-12-06T12:00:00.000Z'), now),
      'ended-early',
    )
    assert.equal(await readSignInEnd(marker, await requestWith('yesterday'), now), 'none')
  })

  it('is forgotten by a cookie that has already gone', async () => {
    assert.match(await forgetSignInEnd(marker), /^app_signed_in_until=;.*Max-Age=0/i)
  })
})
