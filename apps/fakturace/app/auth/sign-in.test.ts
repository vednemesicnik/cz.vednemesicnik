import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { AccessDecision } from './access.server.ts'
import { decideSignIn } from './sign-in.ts'

const DOMAIN = 'vednemesicnik.test'

const PROFILE = {
  email: 'Marie.Horakova@vednemesicnik.test',
  emailVerified: true,
  hostedDomain: DOMAIN,
  name: 'Marie z Googlu',
}

function answering(decision: AccessDecision) {
  return async () => decision
}

describe('decideSignIn', () => {
  it('takes the name of the membership service over the one Google gives', async () => {
    let access = answering({ allowed: true, displayName: 'Marie Horáková' })
    assert.deepEqual(await decideSignIn(PROFILE, DOMAIN, access), {
      allowed: true,
      displayName: 'Marie Horáková',
      email: 'marie.horakova@vednemesicnik.test',
    })
  })

  it("takes Google's name when the service sent none", async () => {
    let decision = await decideSignIn(
      PROFILE,
      DOMAIN,
      answering({ allowed: true, displayName: null }),
    )
    assert.equal(decision.allowed && decision.displayName, 'Marie z Googlu')
  })

  it('refuses a member of the domain by the reason the group gave', async () => {
    for (let reason of ['notlisted', 'unavailable'] as const) {
      assert.deepEqual(await decideSignIn(PROFILE, DOMAIN, answering({ allowed: false, reason })), {
        allowed: false,
        email: 'marie.horakova@vednemesicnik.test',
        reason,
      })
    }
  })

  it('asks no group about an account outside the domain', async () => {
    let decision = await decideSignIn(
      { ...PROFILE, email: 'marie@external.test', hostedDomain: 'external.test' },
      DOMAIN,
      async () => assert.fail('the group was asked'),
    )
    assert.equal(decision.allowed ? 'allowed' : decision.reason, 'domain')
  })
})
