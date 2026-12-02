import * as assert from 'remix/assert'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { logRequests } from './request-log.server.ts'

const CODE = '4/0AfakeAuthorisationCode'
const STATE = 'fakeStateS7fQ2'

/** A router with the request log and nothing else. */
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
  it('logs the return from Google without its code and state', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/admin/sign-in/google/callback?code=${CODE}&state=${STATE}`)
    assert.equal(lines.length, 1)
    assert.match(lines[0]!, / GET \/admin\/sign-in\/google\/callback 200 /)
    assert.equal(lines[0]!.includes(CODE) || lines[0]!.includes(STATE), false)
  })

  it('logs any other query as it is', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch('http://localhost/admin/sign-in?error=not-admin')
    assert.match(lines[0]!, / GET \/admin\/sign-in\?error=not-admin 200 /)
  })
})
