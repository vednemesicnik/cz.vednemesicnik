import * as assert from 'remix/assert'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { logRequests, withoutQueryOf } from './request-log.ts'

const CODE = '4/0AfakeAuthorisationCode'

function loggedRouter() {
  let lines: string[] = []
  let router = createRouter({
    middleware: [
      logRequests(withoutQueryOf(['/sign-in/google/callback']), {
        colors: false,
        log: (line) => lines.push(line),
      }),
      () => new Response('ok'),
    ],
  })
  return { lines, router }
}

describe('logRequests', () => {
  it('leaves the query of a listed path out of the line', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch(`http://localhost/sign-in/google/callback?code=${CODE}&state=s`)
    assert.match(lines[0]!, / GET \/sign-in\/google\/callback 200 /)
    assert.equal(lines[0]!.includes(CODE), false)
  })

  it('logs any other request as it is', async () => {
    let { lines, router } = loggedRouter()
    await router.fetch('http://localhost/sign-in?error=oauth')
    assert.match(lines[0]!, / GET \/sign-in\?error=oauth 200 /)
  })
})
