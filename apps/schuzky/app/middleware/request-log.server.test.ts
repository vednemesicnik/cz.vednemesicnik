import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { logRequests } from './request-log.server.ts'

const TOKEN = 'q3h0nG2p8T5zXvR1cJm7aLwYeB4uKs6dFi9oN0tPgHk'

function loggedRouter() {
  let lines: string[] = []
  let router = createRouter({
    middleware: [
      logRequests({ colors: false, log: (line) => lines.push(line) }),
      () => new Response('ok'),
    ],
  })
  return { lines, router }
}

describe('logRequests', () => {
  it('writes a guest’s link without its token', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/m/Ab12Cd34Ef56Gh78/i/${TOKEN}?from=mail`)
    assert.match(lines[0]!, / GET \/m\/Ab12Cd34Ef56Gh78\/i\/…\?from=mail 200 /)
    assert.equal(lines[0]!.includes(TOKEN), false)
  })

  it('writes an open link without its token', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/m/Ab12Cd34Ef56Gh78/o/${TOKEN}`)
    assert.match(lines[0]!, / GET \/m\/Ab12Cd34Ef56Gh78\/o\/… 200 /)
    assert.equal(lines[0]!.includes(TOKEN), false)
  })

  it('writes a percent-encoded link without its token', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/%6d/Ab12Cd34Ef56Gh78/i/${TOKEN}`)
    await router.fetch(`http://localhost/m/Ab12Cd34Ef56Gh78/%69/${TOKEN}`)
    await router.fetch(`http://localhost/m/Ab12Cd34Ef56Gh78/%6f/${TOKEN}`)
    assert.match(lines[0]!, / GET \/%6d\/Ab12Cd34Ef56Gh78\/i\/… 200 /)
    assert.match(lines[1]!, / GET \/m\/Ab12Cd34Ef56Gh78\/%69\/… 200 /)
    assert.match(lines[2]!, / GET \/m\/Ab12Cd34Ef56Gh78\/%6f\/… 200 /)
    assert.equal(lines.join('\n').includes(TOKEN), false)
  })

  it('leaves out where the sign-in returns, which may carry an open link', async () => {
    let { lines, router } = loggedRouter()
    let back = encodeURIComponent(`/m/Ab12Cd34Ef56Gh78/o/${TOKEN}`)
    await router.fetch(`http://localhost/sign-in?redirectTo=${back}`)
    await router.fetch(`http://localhost/sign-in/google?redirectTo=${back}`)
    await router.fetch(`http://localhost/%73ign-in?redirectTo=${back}`)
    assert.match(lines[0]!, / GET \/sign-in 200 /)
    assert.match(lines[1]!, / GET \/sign-in\/google 200 /)
    assert.match(lines[2]!, / GET \/%73ign-in 200 /)
    assert.equal(lines.join('\n').includes(TOKEN), false)
  })

  it('leaves out what was typed into the invitee search', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch('http://localhost/new/directory?q=Kr%C3%A1lov%C3%A1')
    assert.match(lines[0]!, / GET \/new\/directory 200 /)
    assert.equal(lines[0]!.includes('q='), false)
  })

  it('leaves out Google’s answer to a sign-in', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch('http://localhost/sign-in/google/callback?code=secret&state=s')
    assert.equal(lines[0]!.includes('secret'), false)
  })

  it('leaves out Google’s answer to the consent for the app’s account', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch('http://localhost/settings/account/callback?code=secret&state=s')
    assert.match(lines[0]!, / GET \/settings\/account\/callback 200 /)
    assert.equal(lines[0]!.includes('secret'), false)
  })

  it('never writes the meeting cookie, sent or set', async () => {
    let lines: string[] = []
    let router = createRouter({
      middleware: [
        logRequests({ colors: false, log: (line) => lines.push(line) }),
        () =>
          new Response(null, {
            headers: { Location: '/m/Ab12Cd34Ef56Gh78', 'Set-Cookie': `schuzky_guest=${TOKEN}` },
            status: 303,
          }),
      ],
    })
    await router.fetch(
      new Request('http://localhost/m/Ab12Cd34Ef56Gh78', {
        headers: { Cookie: `schuzky_guest=${TOKEN}` },
      }),
    )
    assert.equal(lines.length, 1)
    assert.equal(lines[0]!.includes(TOKEN), false)
  })

  it('logs a meeting’s own pages as they are', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch('http://localhost/m/Ab12Cd34Ef56Gh78')
    await router.fetch('http://localhost/m/Ab12Cd34Ef56Gh78/confirm/7')
    assert.match(lines[0]!, / GET \/m\/Ab12Cd34Ef56Gh78 200 /)
    assert.match(lines[1]!, / GET \/m\/Ab12Cd34Ef56Gh78\/confirm\/7 200 /)
  })
})
