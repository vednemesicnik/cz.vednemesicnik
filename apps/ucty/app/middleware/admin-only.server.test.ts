import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { isAdminPath } from './admin-only.server.ts'

describe('isAdminPath', () => {
  it('knows the administrators’ pages by their first segment', () => {
    for (let path of [
      '/requests',
      '/settings',
      '/sign-in',
      '/sign-in/google',
      '/sign-in/google/callback',
      '/sign-out',
    ]) {
      assert.equal(isAdminPath(path), true, path)
    }
  })

  it('leaves the applicant’s pages and everything else without a session', () => {
    for (let path of ['/', '/code', '/code/resend', '/sent', '/favicon.svg', '/admin', '/api']) {
      assert.equal(isAdminPath(path), false, path)
    }
  })
})
