import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { decideSignIn } from './sign-in.ts'

const EVA = {
  email: 'Eva.Mala@vednemesicnik.test',
  emailVerified: true,
  hostedDomain: 'vednemesicnik.test',
  name: 'Eva Malá',
}

describe('decideSignIn', () => {
  it('lets in any verified account on the domain, its address lower-cased', () => {
    assert.deepEqual(decideSignIn(EVA, 'vednemesicnik.test'), {
      allowed: true,
      displayName: 'Eva Malá',
      email: 'eva.mala@vednemesicnik.test',
    })
  })

  it('names an account without a name by its address', () => {
    let decision = decideSignIn({ ...EVA, name: null }, 'vednemesicnik.test')
    assert.equal(decision.allowed && decision.displayName, 'eva.mala@vednemesicnik.test')
  })

  it('refuses an unverified address, a personal account and another domain alike', () => {
    let refused = { allowed: false, reason: 'domain' }
    assert.deepEqual(decideSignIn({ ...EVA, emailVerified: false }, 'vednemesicnik.test'), refused)
    assert.deepEqual(decideSignIn({ ...EVA, hostedDomain: null }, 'vednemesicnik.test'), refused)
    assert.deepEqual(
      decideSignIn(
        { ...EVA, email: 'eva@external.test', hostedDomain: 'external.test' },
        'vednemesicnik.test',
      ),
      refused,
    )
    assert.deepEqual(
      decideSignIn({ ...EVA, email: 'eva@external.test' }, 'vednemesicnik.test'),
      refused,
    )
  })

  it('refuses everybody when no domain is configured', () => {
    assert.equal(decideSignIn(EVA, '').allowed, false)
  })
})
