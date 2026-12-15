import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { accountDatabase } from '../fixtures/account-database.ts'
import { createAccountStore } from './account-store.server.ts'
import { connectAccount, createAccountProvider } from './connect.server.ts'

const AT = Temporal.Instant.from('2026-11-17T08:00:00Z')
const EXPECTED = 'app@vednemesicnik.test'
const SCOPES = ['scope/files', 'scope/people']
const OPTIONS = { at: AT, by: 'marie@vednemesicnik.test', expectedEmail: EXPECTED, scopes: SCOPES }

const GOOD = {
  claims: { email: EXPECTED, email_verified: true },
  refreshToken: 'test-refresh-token',
  scopes: ['openid', 'email', ...SCOPES],
}

describe('createAccountProvider', () => {
  it('has no provider without a client, and one for each domain and account', () => {
    let client = { callbackPath: '/callback', origin: 'http://localhost:44100', scopes: SCOPES }
    assert.equal(
      createAccountProvider({ ...client, credentials: null })('vednemesicnik.test', EXPECTED),
      null,
    )

    let provider = createAccountProvider({
      ...client,
      credentials: { clientId: 'id', clientSecret: 'secret' },
    })
    let first = provider('vednemesicnik.test', EXPECTED)
    assert.ok(first !== null)
    assert.equal(provider('vednemesicnik.test', EXPECTED), first)
    assert.notEqual(provider('vednemesicnik.test', 'other@vednemesicnik.test'), first)
  })
})

describe('connectAccount', () => {
  it('stores the account Google vouched for', async () => {
    let app = await accountDatabase()
    try {
      let store = createAccountStore(app.database, {
        area: 'account',
        key: Buffer.alloc(32, 3),
        table: 'app_account',
      })
      assert.deepEqual(await connectAccount(store, GOOD, OPTIONS), { ok: true })
      assert.deepEqual(await store.state(), {
        connectedAt: AT,
        email: EXPECTED,
        status: 'connected',
      })
      assert.equal(await store.refreshToken(AT), 'test-refresh-token')
    } finally {
      await app.close()
    }
  })

  it('writes nothing when it refuses', async () => {
    let app = await accountDatabase()
    try {
      let store = createAccountStore(app.database, {
        area: 'account',
        key: Buffer.alloc(32, 3),
        table: 'app_account',
      })
      let refused = [
        { ...GOOD, claims: { email: 'jan.novak@vednemesicnik.test', email_verified: true } },
        { ...GOOD, claims: { email: EXPECTED } },
        { ...GOOD, scopes: ['openid', 'email', 'scope/files'] },
        { ...GOOD, refreshToken: undefined },
        { ...GOOD, refreshToken: '' },
      ]
      for (let returned of refused) {
        assert.equal((await connectAccount(store, returned, OPTIONS)).ok, false)
      }
      assert.deepEqual(await store.state(), { status: 'not-connected' })
    } finally {
      await app.close()
    }
  })
})
