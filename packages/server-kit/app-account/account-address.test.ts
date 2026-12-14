import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { accountDomain, shortAccount } from './account-address.ts'

describe('the two parts of the address', () => {
  it('splits it at the @, which stays with the name', () => {
    assert.equal(shortAccount('app@vednemesicnik.test'), 'app@')
    assert.equal(accountDomain('app@vednemesicnik.test'), 'vednemesicnik.test')
  })
})
