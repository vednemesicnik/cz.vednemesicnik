import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { createSessionCookie, createSignedInUntilCookie } from './cookies.ts'

const ENVIRONMENT = { NODE_ENV: 'test', SESSION_SECRET: 'test-secret' }
const LIFETIME = Temporal.Duration.from({ hours: 24 })

describe('sign-in cookies', () => {
  it('go to every path of the app unless the app narrows them', async () => {
    let options = { lifetime: LIFETIME, prefix: 'app' }
    for (let cookie of [
      createSessionCookie(ENVIRONMENT, options),
      createSignedInUntilCookie(ENVIRONMENT, options),
    ]) {
      assert.match(await cookie.serialize('value'), /; Path=\/(;|$)/)
    }
  })

  it('go only under the path the app names', async () => {
    let options = { lifetime: LIFETIME, path: '/admin', prefix: 'app' }
    for (let cookie of [
      createSessionCookie(ENVIRONMENT, options),
      createSignedInUntilCookie(ENVIRONMENT, options),
    ]) {
      assert.match(await cookie.serialize('value'), /; Path=\/admin(;|$)/)
    }
  })
})
