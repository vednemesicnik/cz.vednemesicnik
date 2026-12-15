import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { provideRunningVersion, RunningVersionKey } from './running-version.ts'

describe('provideRunningVersion', () => {
  it('hands every request the version it was given', async () => {
    let router = createRouter({
      middleware: [
        provideRunningVersion({ commit: '7a62267', kind: 'commit' }),
        (context) => Response.json(context.get(RunningVersionKey)),
      ],
    })
    let response = await router.fetch('http://localhost/any')
    assert.deepEqual(await response.json(), { commit: '7a62267', kind: 'commit' })
  })

  it('hands over none when production has no version to show', async () => {
    let router = createRouter({
      middleware: [
        provideRunningVersion(null),
        (context) => Response.json(context.get(RunningVersionKey)),
      ],
    })
    let response = await router.fetch('http://localhost/any')
    assert.equal(await response.json(), null)
  })
})
