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

  it('knows them percent-encoded too, as the router decodes them before it matches', () => {
    for (let path of ['/%72equests', '/%72equests/1/done', '/%73ettings', '/sign%2Din/google']) {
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
      '/admin',
      '/api',
      '/%61pi/v1/requests/status',
      '/%E0requests',
      '/%2Frequests',
    ]) {
      assert.equal(isAdminPath(path), false, path)
    }
  })
})
