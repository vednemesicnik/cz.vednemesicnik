import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createGuestCookie } from './guest-cookie.server.ts'

const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const TOKEN = 'q3h0nG2p8T5zXvR1cJm7aLwYeB4uKs6dFi9oN0tPgHk'

describe('the meeting cookie', () => {
  it('keeps the token, signed, for the meeting’s path until the link’s end', async () => {
    let cookie = createGuestCookie({ NODE_ENV: 'test' })
    let line = await cookie.serialize('Ab12Cd34', TOKEN, AT.add({ hours: 2 }), AT)
    assert.match(line, /^schuzky_guest=/)
    assert.match(line, /; Path=\/m\/Ab12Cd34(;|$)/)
    assert.match(line, /; Max-Age=7200(;|$)/)
    assert.match(line, /; HttpOnly(;|$)/)
    assert.match(line, /; SameSite=Lax(;|$)/)
    assert.doesNotMatch(line, /; Secure/)

    let value = line.split(';')[0]!
    assert.equal(await cookie.read(new Request('http://x/', { headers: { Cookie: value } })), TOKEN)
    let forged = `schuzky_guest=${encodeURIComponent(btoa(`"${TOKEN}"`))}`
    assert.equal(await cookie.read(new Request('http://x/', { headers: { Cookie: forged } })), null)
  })

  it('is Secure in production', async () => {
    let cookie = createGuestCookie({ NODE_ENV: 'production', SESSION_SECRET: 'secret' })
    assert.match(await cookie.serialize('Ab12Cd34', TOKEN, AT.add({ hours: 1 }), AT), /; Secure/)
  })

  it('is forgotten for the meeting’s path', async () => {
    let cookie = createGuestCookie({ NODE_ENV: 'test' })
    let line = await cookie.forget('Ab12Cd34')
    assert.match(line, /^schuzky_guest=; /)
    assert.match(line, /; Path=\/m\/Ab12Cd34(;|$)/)
    assert.match(line, /; Max-Age=0(;|$)/)
  })
})
