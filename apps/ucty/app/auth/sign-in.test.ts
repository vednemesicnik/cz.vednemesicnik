import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { decideSignIn } from './sign-in.ts'

const DOMAIN = 'vednemesicnik.test'
const listed = async (email: string) => email === 'marie.horakova@vednemesicnik.test'

function profile(overrides: Partial<Parameters<typeof decideSignIn>[0]> = {}) {
  return {
    email: 'Marie.Horakova@vednemesicnik.test',
    emailVerified: true,
    hostedDomain: DOMAIN,
    name: 'Marie Horáková',
    ...overrides,
  }
}

describe('decideSignIn', () => {
  it('lets in a listed administrator, by the address in lower case', async () => {
    assert.deepEqual(await decideSignIn(profile(), DOMAIN, listed), {
      allowed: true,
      displayName: 'Marie Horáková',
      email: 'marie.horakova@vednemesicnik.test',
    })
  })

  it('refuses the domain alone: a member on it who is not listed', async () => {
    let decision = await decideSignIn(
      profile({ email: 'jakub.novak@vednemesicnik.test' }),
      DOMAIN,
      listed,
    )
    assert.deepEqual(decision, {
      allowed: false,
      email: 'jakub.novak@vednemesicnik.test',
      reason: 'not-admin',
    })
  })

  it('refuses as domain what Google did not vouch for on the domain', async () => {
    for (let changed of [
      profile({ emailVerified: false }),
      profile({ hostedDomain: null }),
      profile({ hostedDomain: 'external.test' }),
      profile({ email: 'marie.horakova@external.test' }),
    ]) {
      let decision = await decideSignIn(changed, DOMAIN, listed)
      assert.equal(decision.allowed ? 'allowed' : decision.reason, 'domain')
    }
  })

  it('lets nobody in without a configured domain', async () => {
    let decision = await decideSignIn(profile({ hostedDomain: '' }), '', listed)
    assert.equal(decision.allowed, false)
  })

  it('names the person by the address when Google gives no name', async () => {
    let decision = await decideSignIn(profile({ name: null }), DOMAIN, listed)
    assert.equal(decision.allowed && decision.displayName, 'marie.horakova@vednemesicnik.test')
  })
})
