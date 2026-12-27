import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { logRequests } from './request-log.server.ts'

describe('logRequests', () => {
  it('leaves out what Google returns with and where the sign-in was headed', async () => {
    let lines: string[] = []
    let router = createRouter({
      middleware: [
        logRequests({ colors: false, log: (line) => lines.push(line) }),
        () => new Response('ok'),
      ],
    })
    for (let path of [
      '/sign-in/google/callback?code=tajne&state=tajne',
      '/sign-in/google?redirectTo=%2Ftajne',
      '/sign-in?redirectTo=%2Ftajne',
      '/boards/spolek?retry=1',
    ]) {
      await router.fetch(`http://localhost${path}`)
    }

    assert.equal(lines.length, 4)
    assert.equal(lines.join('\n').includes('tajne'), false)
    assert.match(lines[3]!, /\/boards\/spolek\?retry=1/)
  })
})
