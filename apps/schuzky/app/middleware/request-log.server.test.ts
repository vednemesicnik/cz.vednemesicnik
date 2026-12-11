import * as assert from 'remix/assert'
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

  it('logs a meeting’s own page as it is', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch('http://localhost/m/Ab12Cd34Ef56Gh78')
    assert.match(lines[0]!, / GET \/m\/Ab12Cd34Ef56Gh78 200 /)
  })
})
