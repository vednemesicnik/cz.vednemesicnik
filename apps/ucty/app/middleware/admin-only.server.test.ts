import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { firstSegments } from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import { describe, it } from 'remix/test'

import { routes } from '../routes.ts'
import { isAdminPath } from './admin-only.server.ts'

describe('isAdminPath', () => {
  it('knows the administrators’ pages by the prefix /admin', () => {
    for (let path of [
      '/admin',
      '/admin/',
      '/admin/requests',
      '/admin/requests/cm4k9w2xq7h5n3p8r6t1v0zb/done',
      '/admin/settings',
      '/admin/sign-in/google/callback',
    ]) {
      assert.equal(isAdminPath(path), true, path)
    }
  })

  it('knows it percent-encoded too, as the router decodes it before it matches', () => {
    for (let path of [
      '/%61dmin',
      '/%61dmin/requests/cm4k9w2xq7h5n3p8r6t1v0zb/done',
      '/adm%69n/settings',
    ]) {
      assert.equal(isAdminPath(path), true, path)
    }
  })

  it('leaves the applicant’s pages and everything else without a session', () => {
    for (let path of [
      '/',
      '/code',
      '/code/resend',
      '/sent',
      '/favicon.svg',
      '/requests',
      '/settings',
      '/sign-in',
      '/administrator',
      '/ADMIN',
      '/api/v1/requests/status',
      '/%E0admin',
      '/%2Fadmin',
    ]) {
      assert.equal(isAdminPath(path), false, path)
    }
  })
})

describe('the routes', () => {
  it('put every administrators’ page under /admin', () => {
    assert.deepEqual([...new Set(firstSegments(routes.admin))], ['admin'])
  })

  it('start no other page with /admin', () => {
    let { admin: _admin, ...outside } = routes
    assert.equal(firstSegments(outside).includes('admin'), false)
  })
})
