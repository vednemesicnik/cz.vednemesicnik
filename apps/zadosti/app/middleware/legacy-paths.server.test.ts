import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { movedPath } from './legacy-paths.server.ts'

let at = (path: string) => new URL(path, 'https://zadosti.vednemesicnik.test')

describe('movedPath', () => {
  it('sends the administration from /admin to the root, with its query', () => {
    assert.equal(movedPath('GET', at('/admin')), '/')
    assert.equal(movedPath('GET', at('/admin/')), '/')
    assert.equal(
      movedPath('GET', at('/admin/requests/cm4k9w2xq7h5n3p8r6t1v0zb')),
      '/requests/cm4k9w2xq7h5n3p8r6t1v0zb',
    )
    assert.equal(
      movedPath('GET', at('/admin/requests?kind=account&state=done')),
      '/requests?kind=account&state=done',
    )
    assert.equal(movedPath('POST', at('/admin/sign-out')), '/sign-out')
    assert.equal(movedPath('GET', at('/%61dmin/settings')), '/settings')
  })

  it('keeps a path under /admin on this app, however many slashes follow the prefix', () => {
    assert.equal(movedPath('GET', at('/admin//external.test/requests')), '/external.test/requests')
    assert.equal(movedPath('GET', at('/admin/%5Cexternal.test')), '/%5Cexternal.test')
    assert.equal(movedPath('GET', at('/admin/\\\\external.test/x')), '/external.test/x')
  })

  it('sends the form’s old paths under /form/account, with their query', () => {
    assert.equal(movedPath('GET', at('/code')), '/form/account/code')
    assert.equal(movedPath('POST', at('/code')), '/form/account/code')
    assert.equal(movedPath('POST', at('/code/resend')), '/form/account/code/resend')
    assert.equal(movedPath('GET', at('/sent')), '/form/account/sent')
  })

  it('sends the root to the form only for a visit from another app or a form sent', () => {
    assert.equal(movedPath('GET', at('/?from=schuzky')), '/form/account?from=schuzky')
    assert.equal(movedPath('POST', at('/')), '/form/account')
    assert.equal(movedPath('GET', at('/')), null)
    assert.equal(movedPath('GET', at('/?retry=1')), null)
  })

  it('leaves the paths that did not move', () => {
    for (let path of ['/requests', '/settings', '/sign-in', '/form/account', '/administrator']) {
      assert.equal(movedPath('GET', at(path)), null, path)
    }
  })
})
