import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { decideDomainSignIn, domainRefusalMessage, domainSignInMessage } from './domain-decision.ts'

const DOMAIN = 'vednemesicnik.test'

const EVA = {
  email: 'Eva.Mala@vednemesicnik.test',
  emailVerified: true,
  hostedDomain: DOMAIN,
  name: 'Eva Malá',
}

describe('decideDomainSignIn', () => {
  it('lets in any verified account on the domain, its address lower-cased', () => {
    assert.deepEqual(decideDomainSignIn(EVA, DOMAIN), {
      allowed: true,
      displayName: 'Eva Malá',
      email: 'eva.mala@vednemesicnik.test',
    })
  })

  it('names an account without a name by its address', () => {
    let decision = decideDomainSignIn({ ...EVA, name: null }, DOMAIN)
    assert.equal(decision.allowed && decision.displayName, 'eva.mala@vednemesicnik.test')
  })

  it('takes Google’s `hd` in any case', () => {
    assert.equal(
      decideDomainSignIn({ ...EVA, hostedDomain: 'Vednemesicnik.Test' }, DOMAIN).allowed,
      true,
    )
  })

  it('refuses an unverified address, a personal account and another domain alike', () => {
    let refused = { allowed: false, email: 'eva.mala@vednemesicnik.test', reason: 'domain' }
    assert.deepEqual(decideDomainSignIn({ ...EVA, emailVerified: false }, DOMAIN), refused)
    assert.deepEqual(decideDomainSignIn({ ...EVA, hostedDomain: null }, DOMAIN), refused)
    assert.deepEqual(
      decideDomainSignIn(
        { ...EVA, email: 'eva@external.test', hostedDomain: 'external.test' },
        DOMAIN,
      ),
      { allowed: false, email: 'eva@external.test', reason: 'domain' },
    )
    assert.deepEqual(decideDomainSignIn({ ...EVA, email: 'eva@external.test' }, DOMAIN), {
      allowed: false,
      email: 'eva@external.test',
      reason: 'domain',
    })
  })

  it('refuses an address on a subdomain', () => {
    let decision = decideDomainSignIn({ ...EVA, email: 'eva@lists.vednemesicnik.test' }, DOMAIN)
    assert.equal(decision.allowed, false)
  })

  it('refuses everybody when no domain is configured', () => {
    assert.equal(decideDomainSignIn(EVA, '').allowed, false)
    assert.equal(decideDomainSignIn({ ...EVA, hostedDomain: '' }, '').allowed, false)
  })
})

describe('domainSignInMessage', () => {
  it('names the domain for an account off it, and words the expiry and a failed return', () => {
    assert.match(domainSignInMessage('domain', 'vednemesicnik.test'), /@vednemesicnik\.test\.$/)
    assert.equal(
      domainSignInMessage('domain', 'vednemesicnik.test'),
      domainRefusalMessage('vednemesicnik.test'),
    )
    assert.match(domainSignInMessage('expired', 'vednemesicnik.test'), /^Přihlášení vypršelo\./)
    assert.match(
      domainSignInMessage('oauth', 'vednemesicnik.test'),
      /^Zkuste přihlášení přes Google/,
    )
  })
})
