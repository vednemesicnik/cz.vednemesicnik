import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { logRequests } from './request-log.server.ts'

/** The line of each path, requested in turn. */
async function linesOf(paths: readonly string[]): Promise<string[]> {
  let lines: string[] = []
  let router = createRouter({
    middleware: [
      logRequests({ colors: false, log: (line) => lines.push(line) }),
      () => new Response('ok'),
    ],
  })
  for (let path of paths) await router.fetch(`http://localhost${path}`)
  return lines
}

describe('logRequests', () => {
  it('leaves out what Google returns with and where the sign-in was headed', async () => {
    let lines = await linesOf([
      '/sign-in/google/callback?code=tajne&state=tajne',
      '/sign-in/google?redirectTo=%2Ftajne',
      '/sign-in?redirectTo=%2Ftajne',
      '/boards/spolek?retry=1',
    ])

    assert.equal(lines.length, 4)
    assert.equal(lines.join('\n').includes('tajne'), false)
    assert.match(lines[3]!, /\/boards\/spolek\?retry=1/)
  })
  it('leaves out what somebody looks for in an archive', async () => {
    let lines = await linesOf([
      '/boards/spolek/archive?q=tajne',
      '/boards/spolek/archive?q=tajne&page=2',
      '/boards/spolek/%61rchive?q=tajne',
    ])

    assert.equal(lines.length, 3)
    assert.equal(lines.join('\n').includes('tajne'), false)
    assert.match(lines[0]!, /\/boards\/spolek\/archive/)
  })
})
