import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { accountDomain, decideConnection, shortAccount } from './connection.ts'

const EXPECTED = 'app@vednemesicnik.test'
const TERMS = { expectedEmail: EXPECTED, scopes: ['scope/files', 'scope/people'] }

const GOOD = {
  email: EXPECTED,
  hasRefreshToken: true,
  isEmailVerified: true,
  scopes: ['openid', 'email', ...TERMS.scopes],
}

describe('decideConnection', () => {
  it('accepts the expected account with every scope and a refresh token, in any case', () => {
    assert.deepEqual(decideConnection(GOOD, TERMS), { ok: true })
    assert.deepEqual(decideConnection({ ...GOOD, email: 'App@Vednemesicnik.test' }, TERMS), {
      ok: true,
    })
  })

  it('names another account before a missing permission', () => {
    assert.deepEqual(
      decideConnection(
        { ...GOOD, email: 'jan.novak@vednemesicnik.test', scopes: ['openid'] },
        TERMS,
      ),
      { email: 'jan.novak@vednemesicnik.test', ok: false, reason: 'wrong-account' },
    )
  })

  it('refuses the account when any one scope was not granted', () => {
    for (let granted of TERMS.scopes) {
      assert.deepEqual(decideConnection({ ...GOOD, scopes: ['openid', granted] }, TERMS), {
        ok: false,
        reason: 'missing-scope',
      })
    }
  })

  it('cannot store anything without a refresh token or name an unverified address', () => {
    assert.deepEqual(decideConnection({ ...GOOD, hasRefreshToken: false }, TERMS), {
      ok: false,
      reason: 'failed',
    })
    assert.deepEqual(
      decideConnection({ ...GOOD, email: 'jan@vednemesicnik.test', isEmailVerified: false }, TERMS),
      { ok: false, reason: 'failed' },
    )
  })
})

describe('the two parts of the address', () => {
  it('splits it at the @, which stays with the name', () => {
    assert.equal(shortAccount(EXPECTED), 'app@')
    assert.equal(accountDomain(EXPECTED), 'vednemesicnik.test')
  })
})
