import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { accountEmail, accountTokenKey } from './environment.ts'

const KEY = Buffer.alloc(32, 5)

describe('accountTokenKey', () => {
  it('reads the key from the variable the app names', () => {
    let environment = { NODE_ENV: 'production', TOKEN_KEY: KEY.toString('base64') }
    assert.ok(accountTokenKey(environment, 'TOKEN_KEY').equals(KEY))
  })

  it('is missed in production, and a fixed one outside it', () => {
    assert.throws(() => accountTokenKey({ NODE_ENV: 'production' }, 'TOKEN_KEY'), /TOKEN_KEY/)
    assert.ok(accountTokenKey({ NODE_ENV: 'test' }, 'TOKEN_KEY').equals(Buffer.alloc(32, 7)))
  })

  it('refuses a key of another length everywhere', () => {
    let short = Buffer.alloc(16, 5).toString('base64')
    for (let mode of ['production', 'test']) {
      assert.throws(
        () => accountTokenKey({ NODE_ENV: mode, TOKEN_KEY: short }, 'TOKEN_KEY'),
        /Proměnná TOKEN_KEY musí být base64 32 bajtů\./,
      )
    }
  })
})

describe('accountEmail', () => {
  it('reads the address in lower case, and is missed in production', () => {
    let environment = { NODE_ENV: 'production', ACCOUNT_EMAIL: 'App@Vednemesicnik.test' }
    assert.equal(accountEmail(environment, 'ACCOUNT_EMAIL', 'app'), 'app@vednemesicnik.test')
    assert.throws(
      () => accountEmail({ NODE_ENV: 'production' }, 'ACCOUNT_EMAIL', 'app'),
      /ACCOUNT_EMAIL/,
    )
  })

  it('is the mailbox on the configured domain outside production', () => {
    let environment = { AUTHORIZED_DOMAIN: 'vednemesicnik.test', NODE_ENV: 'test' }
    assert.equal(accountEmail(environment, 'ACCOUNT_EMAIL', 'app'), 'app@vednemesicnik.test')
  })
})
