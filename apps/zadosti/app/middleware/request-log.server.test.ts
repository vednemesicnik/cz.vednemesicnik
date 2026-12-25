import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { routes } from '../routes.ts'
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
  for (let callback of [
    routes.admin.google.callback.href(),
    routes.admin.settings.account.callback.href(),
  ]) {
    it(`logs the return from Google to ${callback} without its code and state`, async () => {
      let { lines, router } = loggedRouter()
      await router.fetch(`http://localhost${callback}?code=${CODE}&state=${STATE}`)
      assert.equal(lines.length, 1)
      assert.ok(lines[0]!.includes(` GET ${callback} 200 `), lines[0])
      assert.equal(lines[0]!.includes(CODE) || lines[0]!.includes(STATE), false)
    })
  }

  it('logs any other query as it is', async () => {
    let { lines, router } = loggedRouter()
    let signIn = `${routes.admin.signIn.href()}?error=not-admin`
    await router.fetch(`http://localhost${signIn}`)
    assert.ok(lines[0]!.includes(` GET ${signIn} 200 `), lines[0])
  })
})
