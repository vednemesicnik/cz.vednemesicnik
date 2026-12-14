import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { accountDatabase } from '../fixtures/account-database.ts'
import { type AccountTokenOptions, createAccountToken } from './access-token.server.ts'
import { type AccountStore, createAccountStore } from './account-store.server.ts'

const CREDENTIALS = { clientId: 'test-client', clientSecret: 'test-secret' }
const API_CALL = 'https://www.googleapis.com/drive/v3/files/d-1'
const CONNECTION = {
  by: 'marie@vednemesicnik.test',
  email: 'app@vednemesicnik.test',
  refreshToken: 'test-refresh-token',
}

function answering(status: number, body: unknown): typeof globalThis.fetch {
  return async () => Response.json(body, { status })
}

/** Google's token endpoint answering a new token on every request, counted. */
function tokenEndpoint(expiresIn = 3599) {
  let requests: URLSearchParams[] = []
  let fetch: typeof globalThis.fetch = async (_url, init) => {
    requests.push(init?.body as URLSearchParams)
    return Response.json({ access_token: `access-${requests.length}`, expires_in: expiresIn })
  }
  return { fetch, requests }
}

function now(): Temporal.Instant {
  return Temporal.Now.instant()
}

function tokenOf(store: AccountStore, options: Partial<AccountTokenOptions>) {
  return createAccountToken({ area: 'account', credentials: CREDENTIALS, store, ...options })
}

async function withStore(run: (store: AccountStore) => Promise<void>): Promise<void> {
  let app = await accountDatabase()
  try {
    await run(
      createAccountStore(app.database, {
        area: 'account',
        key: Buffer.alloc(32, 3),
        table: 'app_account',
      }),
    )
  } finally {
    await app.close()
  }
}

async function withConnectedAccount(run: (store: AccountStore) => Promise<void>): Promise<void> {
  await withStore(async (store) => {
    await store.connect({ ...CONNECTION, at: now() })
    await run(store)
  })
}

describe('the app account’s access token', () => {
  it('exchanges the stored refresh token', async () => {
    await withConnectedAccount(async (store) => {
      let google = tokenEndpoint()
      let result = await tokenOf(store, { fetch: google.fetch }).token()

      assert.equal(result.ok, true)
      assert.equal(result.ok && result.accessToken, 'access-1')
      assert.equal(google.requests[0]?.get('refresh_token'), 'test-refresh-token')
      assert.equal(google.requests[0]?.get('grant_type'), 'refresh_token')
    })
  })

  it('keeps the token for the next call, one request for both', async () => {
    await withConnectedAccount(async (store) => {
      let google = tokenEndpoint()
      let account = tokenOf(store, { fetch: google.fetch })
      let first = await account.token()
      let second = await account.token()

      assert.equal(google.requests.length, 1)
      assert.equal(second.ok && second.accessToken, first.ok && first.accessToken)
    })
  })

  it('asks again five minutes before Google’s expiry, and not a moment sooner', async () => {
    await withConnectedAccount(async (store) => {
      let start = now()
      let at = start
      let google = tokenEndpoint(3600)
      let account = tokenOf(store, { fetch: google.fetch, now: () => at })
      await account.token()

      at = start.add({ minutes: 54, seconds: 59 })
      await account.token()
      assert.equal(google.requests.length, 1)

      at = start.add({ minutes: 55 })
      let renewed = await account.token()
      assert.equal(google.requests.length, 2)
      assert.equal(renewed.ok && renewed.accessToken, 'access-2')
    })
  })

  it('shares one refresh among callers that ask at once', async () => {
    await withConnectedAccount(async (store) => {
      let requests = 0
      let answer: (response: Response) => void = () => {}
      let account = tokenOf(store, {
        fetch: () => {
          requests += 1
          return new Promise((resolve) => (answer = resolve))
        },
      })
      let both = Promise.all([account.token(), account.token()])
      while (requests === 0) await new Promise((resolve) => setTimeout(resolve, 1))
      answer(Response.json({ access_token: 'shared', expires_in: 3599 }))
      let [first, second] = await both

      assert.equal(requests, 1)
      assert.equal(first.ok && first.accessToken, 'shared')
      assert.equal(second.ok && second.accessToken, 'shared')
    })
  })

  it('gives up on a token request that does not answer in time, and changes nothing', async () => {
    await withConnectedAccount(async (store) => {
      let account = tokenOf(store, {
        fetch: (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
          }),
        timeoutMs: 10,
      })

      /* `AbortSignal.timeout` does not keep the process alive, and nothing else in a test does. */
      let keepAlive = setTimeout(() => {}, 1_000)
      try {
        assert.deepEqual(await account.token(), { ok: false, reason: 'unavailable' })
      } finally {
        clearTimeout(keepAlive)
      }
      assert.equal((await store.state()).status, 'connected')
    })
  })

  it('turns the account Odpojeno when Google says invalid_grant', async () => {
    await withConnectedAccount(async (store) => {
      let requests = 0
      let account = tokenOf(store, {
        fetch: async () => {
          requests += 1
          return Response.json(
            { error: 'invalid_grant', error_description: 'Token has been revoked.' },
            { status: 400 },
          )
        },
      })

      assert.deepEqual(await account.token(), { ok: false, reason: 'disconnected' })
      assert.equal((await store.state()).status, 'disconnected')
      assert.deepEqual(await account.token(), { ok: false, reason: 'disconnected' })
      assert.equal(requests, 1)
    })
  })

  it('drops the kept token once the account is Odpojeno, and asks again once it is connected', async () => {
    await withConnectedAccount(async (store) => {
      let google = tokenEndpoint()
      let account = tokenOf(store, { fetch: google.fetch })
      await account.token()

      await store.markDisconnected(now())
      assert.deepEqual(await account.token(), { ok: false, reason: 'disconnected' })
      assert.equal(google.requests.length, 1)

      await store.connect({ ...CONNECTION, at: now(), refreshToken: 'test-refresh-token-2' })
      let reconnected = await account.token()
      assert.equal(google.requests.length, 2)
      assert.equal(google.requests[1]?.get('refresh_token'), 'test-refresh-token-2')
      assert.equal(reconnected.ok && reconnected.accessToken, 'access-2')
    })
  })

  it('drops the kept token when an API answers 401 to it, and only to it', async () => {
    await withConnectedAccount(async (store) => {
      let google = tokenEndpoint()
      let account = tokenOf(store, {
        fetch: async (url, init) =>
          String(url) === API_CALL ? new Response(null, { status: 401 }) : google.fetch(url, init),
      })
      await account.token()

      await account.fetch(API_CALL, { headers: { Authorization: 'Bearer an-older-token' } })
      await account.token()
      assert.equal(google.requests.length, 1)

      await account.fetch(API_CALL, { headers: { Authorization: 'Bearer access-1' } })
      let renewed = await account.token()
      assert.equal(google.requests.length, 2)
      assert.equal(renewed.ok && renewed.accessToken, 'access-2')
    })
  })

  it('reaches Odpojeno on the call after an API refused a revoked grant’s token', async () => {
    await withConnectedAccount(async (store) => {
      let isRevoked = false
      let account = tokenOf(store, {
        fetch: async (url) => {
          if (String(url) === API_CALL) return new Response(null, { status: 401 })
          return isRevoked
            ? Response.json({ error: 'invalid_grant' }, { status: 400 })
            : Response.json({ access_token: 'kept', expires_in: 3599 })
        },
      })
      await account.token()
      isRevoked = true

      await account.fetch(API_CALL, { headers: { Authorization: 'Bearer kept' } })
      assert.deepEqual(await account.token(), { ok: false, reason: 'disconnected' })
      assert.equal((await store.state()).status, 'disconnected')
    })
  })

  it('changes nothing when Google is only unavailable', async () => {
    await withConnectedAccount(async (store) => {
      let failing = [
        answering(500, { error: 'internal_failure' }),
        async () => {
          throw new Error('network down')
        },
      ]

      for (let fetch of failing) {
        assert.deepEqual(await tokenOf(store, { fetch }).token(), {
          ok: false,
          reason: 'unavailable',
        })
      }
      assert.equal((await store.state()).status, 'connected')
    })
  })

  it('asks nobody while the account is not connected', async () => {
    await withStore(async (store) => {
      let result = await tokenOf(store, {
        fetch: async () => {
          throw new Error('must not be called')
        },
      }).token()
      assert.deepEqual(result, { ok: false, reason: 'not-connected' })
    })
  })
})
