import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { firstSegmentOf, outsideSegments } from './path-scope.ts'

describe('the path scope', () => {
  it('decodes the first segment as the router does, and keeps a malformed one as written', () => {
    assert.equal(firstSegmentOf('/%61pi/v1/portal/waiting'), 'api')
    assert.equal(firstSegmentOf('/api'), 'api')
    assert.equal(firstSegmentOf('/%E0%A4%A/x'), '%E0%A4%A')
    assert.equal(firstSegmentOf('/'), '')
  })

  it('runs the middleware everywhere but the skipped segments', async () => {
    let ran: string[] = []
    let scoped = outsideSegments(['api'], (context, next) => {
      ran.push(context.url.pathname)
      return next()
    })
    let next = async () => new Response('ok')
    for (let path of ['/api/v1/x', '/%61pi/v1/x', '/issues', '/l/key/article']) {
      await scoped({ url: new URL(path, 'http://127.0.0.1') } as never, next)
    }
    assert.deepEqual(ran, ['/issues', '/l/key/article'])
  })
})
