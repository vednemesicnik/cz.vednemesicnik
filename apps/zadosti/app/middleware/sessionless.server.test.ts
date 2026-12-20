import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { firstSegments } from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import { describe, it } from 'remix/test'

import { routes } from '../routes.ts'
import { isSessionlessPath } from './sessionless.server.ts'

describe('isSessionlessPath', () => {
  it('knows the public forms and the API by their first segment', () => {
    for (let path of [
      '/form/account',
      '/form/account/code',
      '/form/account/code/resend',
      '/form/account/sent',
      '/api/v1/requests/status',
      '/api/v1/portal/waiting',
    ]) {
      assert.equal(isSessionlessPath(path), true, path)
    }
  })

  it('knows them percent-encoded too, as the router decodes them before it matches', () => {
    for (let path of ['/%66orm/account', '/f%6Frm/account/code', '/%61pi/v1/requests/status']) {
      assert.equal(isSessionlessPath(path), true, path)
    }
  })

  it('leaves every other path with a session', () => {
    for (let path of [
      '/',
      '/requests',
      '/requests/cm4k9w2xq7h5n3p8r6t1v0zb/done',
      '/settings',
      '/sign-in',
      '/sign-in/google/callback',
      '/formular',
      '/FORM/account',
      '/apis',
      '/%E0form',
      '/%2Fform/account',
    ]) {
      assert.equal(isSessionlessPath(path), false, path)
    }
  })
})

describe('the routes', () => {
  it('put every public form under /form', () => {
    assert.deepEqual([...new Set(firstSegments(routes.form))], ['form'])
  })

  it('start no page of the administration with /form or /api', () => {
    let segments = firstSegments(routes.admin)
    assert.equal(segments.includes('form'), false)
    assert.equal(segments.includes('api'), false)
  })

  it('start no page with /admin, which the paths before the move are sent from', () => {
    assert.equal(firstSegments(routes).includes('admin'), false)
  })
})
