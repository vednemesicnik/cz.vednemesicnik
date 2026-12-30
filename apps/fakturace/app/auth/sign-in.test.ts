import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { AccessDecision } from './access.server.ts'
import { decideSignIn, type SignInPolicy } from './sign-in.ts'

const DOMAIN = 'vednemesicnik.test'

const PROFILE = {
  email: 'Marie.Horakova@vednemesicnik.test',
  emailVerified: true,
  hostedDomain: DOMAIN,
  name: 'Marie z Googlu',
}

function knowing(decision: AccessDecision, administers = false): SignInPolicy {
  return { decideAccess: async () => decision, isAdministrator: async () => administers }
}

describe('decideSignIn', () => {
  it('takes the name of the membership service over the one Google gives', async () => {
    let access = knowing({ displayName: 'Marie Horáková', standing: 'member' })
    assert.deepEqual(await decideSignIn(PROFILE, DOMAIN, access), {
      allowed: true,
      displayName: 'Marie Horáková',
      email: 'marie.horakova@vednemesicnik.test',
      standing: 'member',
    })
  })

  it("takes Google's name when the service sent none", async () => {
    let decision = await decideSignIn(
      PROFILE,
      DOMAIN,
      knowing({ displayName: null, standing: 'member' }),
    )
    assert.equal(decision.allowed && decision.displayName, 'Marie z Googlu')
  })

  it('refuses whoever is no member by what the groups said', async () => {
    for (let [standing, reason] of [
      ['outside', 'notlisted'],
      ['unverified', 'unavailable'],
    ] as const) {
      assert.deepEqual(await decideSignIn(PROFILE, DOMAIN, knowing({ standing })), {
        allowed: false,
        email: 'marie.horakova@vednemesicnik.test',
        reason,
      })
    }
  })

  it('lets an administrator in whatever the groups said', async () => {
    for (let standing of ['outside', 'unverified'] as const) {
      assert.deepEqual(await decideSignIn(PROFILE, DOMAIN, knowing({ standing }, true)), {
        allowed: true,
        displayName: 'Marie z Googlu',
        email: 'marie.horakova@vednemesicnik.test',
        standing,
      })
    }
  })

  it('asks no group about an account outside the domain', async () => {
    let decision = await decideSignIn(
      { ...PROFILE, email: 'marie@external.test', hostedDomain: 'external.test' },
      DOMAIN,
      {
        decideAccess: async () => assert.fail('the group was asked'),
        isAdministrator: async () => assert.fail('the administrators were asked'),
      },
    )
    assert.equal(decision.allowed ? 'allowed' : decision.reason, 'domain')
  })
})
