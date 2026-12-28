import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { isEmailLike } from './email-address.ts'

describe('an address that reads as one', () => {
  it('takes the shapes real addresses have', () => {
    assert.equal(isEmailLike('jan.vzorovy@vednemesicnik.test'), true)
    assert.equal(isEmailLike('faktury+2026@spolek.external.test'), true)
    assert.equal(isEmailLike('podatelna@urad.mesto.external.test'), true)
  })

  it('refuses the typos it is there for', () => {
    assert.equal(isEmailLike('jan.vzorovy.vednemesicnik.test'), false)
    assert.equal(isEmailLike('jan.vzorovy@priklad'), false)
    assert.equal(isEmailLike('jan.vzorovy@.cz'), false)
    assert.equal(isEmailLike('jan vzorovy@vednemesicnik.test'), false)
    assert.equal(isEmailLike('jan@vzorovy@vednemesicnik.test'), false)
  })

  it('lets no line break through, so no second header can ride in on it', () => {
    assert.equal(isEmailLike('jan@vednemesicnik.test\nBcc: nekdo@vednemesicnik.test'), false)
  })
})
