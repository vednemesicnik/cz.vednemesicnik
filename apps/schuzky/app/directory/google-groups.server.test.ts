import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createFakeWorkspace } from './fake-workspace.server.ts'
import { createGoogleGroups } from './google-groups.server.ts'
import { createGoogleRead } from '../google/google-read.server.ts'

describe('createGoogleGroups', () => {
  it('gives a group and everything in it one time limit together', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let google = createFakeWorkspace({
      groups: {
        'rada@vednemesicnik.test': {
          members: [{ email: 'web@vednemesicnik.test', type: 'GROUP' }],
        },
        'web@vednemesicnik.test': { members: [{ email: 'eva.mala@vednemesicnik.test' }] },
      },
    })
    let account: typeof google.account = {
      ...google.account,
      async fetch(input, init) {
        await new Promise((resolve) => setTimeout(resolve, 30))
        return google.account.fetch(input, init)
      },
    }
    let membersOf = (timeoutMs: number) =>
      createGoogleGroups({
        domain: 'vednemesicnik.test',
        read: createGoogleRead({ account, area: 'directory', reportError() {} }),
        timeoutMs,
      })

    assert.equal((await membersOf(5_000)('rada@vednemesicnik.test')).status, 'ok')
    // Each call fits the limit; the two groups after one another do not.
    assert.equal((await membersOf(80)('rada@vednemesicnik.test')).status, 'unavailable')

    // The caller's own time ends it too, and nothing is asked once it is up.
    let deadline = AbortSignal.timeout(80)
    let group = membersOf(5_000)
    assert.equal((await group('rada@vednemesicnik.test', deadline)).status, 'unavailable')
    let asked = google.asked.length
    assert.equal((await group('web@vednemesicnik.test', deadline)).status, 'unavailable')
    assert.equal(google.asked.length, asked)
  })
})
