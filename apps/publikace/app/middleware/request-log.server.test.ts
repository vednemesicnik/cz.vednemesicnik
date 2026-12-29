import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { logRequests } from './request-log.server.ts'

const KEY = 'k7Qm2xR4pT9a'
const CODE = '4/0AfakeAuthorisationCode'
const STATE = 'fakeStateS7fQ2'

/** A router with the request log and nothing else; a path ending in `/missing` answers 404. */
function loggedRouter() {
  let lines: string[] = []
  let router = createRouter({
    middleware: [
      logRequests({ colors: false, log: (line) => lines.push(line) }),
      (context) =>
        new Response('ok', { status: context.url.pathname.endsWith('/missing') ? 404 : 200 }),
    ],
  })
  return { lines, router }
}

describe('logRequests', () => {
  it('logs a shared link’s page without its key', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/l/${KEY}/article`)
    assert.equal(lines.length, 1)
    assert.match(lines[0]!, /^\[.+\] GET \/l\/…\/article 200 /)
    assert.equal(lines[0]!.includes(KEY), false)
  })

  it('leaves the key out of a send and of a refusal', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/l/${KEY}/artworks/files/7/remove`, { method: 'POST' })
    await router.fetch(`http://localhost/l/${KEY}/missing`)
    assert.match(lines[0]!, / POST \/l\/…\/artworks\/files\/7\/remove 200 /)
    assert.match(lines[1]!, / GET \/l\/…\/missing 404 /)
    assert.equal(
      lines.some((line) => line.includes(KEY)),
      false,
    )
  })

  it('leaves the key out of a percent-encoded link and of one with characters after it', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/%6c/${KEY}/article`)
    await router.fetch(`http://localhost/l/${KEY}/$&`)
    assert.match(lines[0]!, / GET \/%6c\/…\/article 200 /)
    assert.ok(lines[1]!.includes(' GET /l/…/$& 200 '))
    assert.equal(lines.join('\n').includes(KEY), false)
  })

  it('logs every other path as it is, the query included', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch('http://localhost/issues/2026-01?state=all')
    assert.match(lines[0]!, / GET \/issues\/2026-01\?state=all 200 /)
  })

  it('logs the roster without whom somebody searched for, on the way through the sign-in too', async () => {
    let { lines, router } = loggedRouter()
    let returnTo = encodeURIComponent('/newsroom?q=novak')
    await router.fetch('http://localhost/newsroom?state=former&q=novak')
    await router.fetch('http://localhost/%6eewsroom/new?q=novak')
    await router.fetch(`http://localhost/sign-in?redirectTo=${returnTo}`)
    await router.fetch(`http://localhost/sign-in/google?silent=1&redirectTo=${returnTo}`)
    await router.fetch('http://localhost/newsroom/a%2Fb?q=novak')
    assert.match(lines[0]!, / GET \/newsroom 200 /)
    assert.match(lines[1]!, / GET \/%6eewsroom\/new 200 /)
    assert.match(lines[2]!, / GET \/sign-in 200 /)
    assert.match(lines[3]!, / GET \/sign-in\/google 200 /)
    assert.equal(lines.join('\n').includes('novak'), false)
  })

  it('logs the sign-in callback without its code and state', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/sign-in/google/callback?state=${STATE}&code=${CODE}`)
    assert.equal(lines.length, 1)
    assert.match(lines[0]!, /^\[.+\] GET \/sign-in\/google\/callback 200 /)
    assert.equal(/[?]|code|state|fake/.test(lines[0]!), false)
  })

  it('logs the account connection’s callback without its code and state', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/settings/account/callback?state=${STATE}&code=${CODE}`)
    assert.equal(lines.length, 1)
    assert.match(lines[0]!, /^\[.+\] GET \/settings\/account\/callback 200 /)
    assert.equal(/[?]|code|state|fake/.test(lines[0]!), false)
  })
})
