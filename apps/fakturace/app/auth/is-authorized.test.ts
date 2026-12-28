import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it, type TestContext } from 'remix/test'

import {
  createAllowlistAuthorization,
  createAppsScriptAuthorization,
  parseAllowlist,
  type VerifiedGoogleProfile,
} from './is-authorized.server.ts'

const DOMAIN = 'vednemesicnik.test'

function profile(overrides: Partial<VerifiedGoogleProfile> = {}): VerifiedGoogleProfile {
  return {
    email: `jan.vzorovy@${DOMAIN}`,
    emailVerified: true,
    hostedDomain: DOMAIN,
    name: 'Jan Vzorový',
    subject: '1234567890',
    ...overrides,
  }
}

describe('parseAllowlist', () => {
  it('reads e-mails with optional display names', () => {
    assert.deepEqual(parseAllowlist('a@external.test; b@external.test=Bára Vzorová '), [
      { email: 'a@external.test' },
      { email: 'b@external.test', name: 'Bára Vzorová' },
    ])
  })

  it('lower-cases e-mails and ignores empty entries', () => {
    assert.deepEqual(parseAllowlist(' A@EXTERNAL.TEST ;; '), [{ email: 'a@external.test' }])
  })

  it('reads an empty setting as an empty list', () => {
    assert.deepEqual(parseAllowlist(''), [])
  })
})

describe('allowlist authorization', () => {
  let check = createAllowlistAuthorization({ allowedDomain: DOMAIN, editors: [] })

  it('admits an account on the hosted domain', async () => {
    let decision = await check(profile())

    assert.equal(decision.allowed, true)
    assert.equal(decision.allowed && decision.editor.email, `jan.vzorovy@${DOMAIN}`)
    assert.equal(decision.allowed && decision.editor.displayName, 'Jan Vzorový')
  })

  it('refuses an unverified e-mail', async () => {
    let decision = await check(profile({ emailVerified: false }))
    assert.equal(decision.allowed, false)
  })

  /*
   * `hd` on the authorization request is only a hint to Google's account chooser;
   * a personal account can still come back. This is the check that actually holds.
   */
  it('refuses a personal account even when the address looks right', async () => {
    let decision = await check(profile({ hostedDomain: null }))
    assert.equal(decision.allowed, false)
  })

  it('refuses another Workspace domain', async () => {
    let decision = await check(
      profile({ email: 'kdo@external.test', hostedDomain: 'external.test' }),
    )
    assert.equal(decision.allowed, false)
  })

  it('refuses when the claim and the address disagree', async () => {
    let decision = await check(profile({ email: 'kdo@external.test' }))
    assert.equal(decision.allowed, false)
  })

  /* Getting this backwards would open the app to every Google account alive. */
  it('admits nobody when neither a domain nor an allowlist is configured', async () => {
    let closed = createAllowlistAuthorization({ allowedDomain: '', editors: [] })

    assert.equal((await closed(profile())).allowed, false)
    assert.equal((await closed(profile({ hostedDomain: null }))).allowed, false)
  })

  it('admits an explicitly listed address outside the domain', async () => {
    let listed = createAllowlistAuthorization({
      allowedDomain: DOMAIN,
      editors: [{ email: 'host@external.test', name: 'Hostující účetní' }],
    })

    let decision = await listed(
      profile({ email: 'host@external.test', hostedDomain: 'external.test' }),
    )

    assert.equal(decision.allowed, true)
    assert.equal(decision.allowed && decision.editor.displayName, 'Hostující účetní')
  })

  it('matches the allowlist case-insensitively', async () => {
    let listed = createAllowlistAuthorization({
      allowedDomain: '',
      editors: parseAllowlist('Admin@Vednemesicnik.test'),
    })

    assert.equal((await listed(profile({ email: `ADMIN@${DOMAIN}` }))).allowed, true)
  })
})

describe('apps-script authorization', () => {
  function withResponse(testContext: TestContext, body: unknown, init: ResponseInit = {}) {
    testContext.mock.method(
      globalThis,
      'fetch',
      async () => new Response(JSON.stringify(body), init),
    )

    return createAppsScriptAuthorization({
      endpoint: 'https://script.google.com/macros/s/x/exec',
      group: `skupina@${DOMAIN}`,
      secret: 'tajne',
    })
  }

  it('admits a group member', async (testContext) => {
    let check = withResponse(testContext, { displayName: 'Jan Vzorový', isMember: true, ok: true })
    let decision = await check(profile())

    assert.equal(decision.allowed, true)
    assert.equal(decision.allowed && decision.editor.displayName, 'Jan Vzorový')
  })

  it('refuses a non-member', async (testContext) => {
    let decision = await withResponse(testContext, { isMember: false, ok: true })(profile())

    assert.equal(decision.allowed, false)
    // A settled "no" — safe to trust for the authorization window.
    assert.equal(decision.allowed === false && decision.retryable, false)
  })

  /*
   * The distinction that matters: a service failure is "don't know", not "no". It
   * must be marked retryable so nothing caches it — otherwise one blip locks
   * everybody out for the whole ten-minute window.
   */
  it('treats a service error as unknown, not as a refusal', async (testContext) => {
    for (let [body, init] of [
      [{ error: 'directory_unavailable', ok: false }, {}],
      [{ ok: true }, { status: 500 }],
    ] as const) {
      let decision = await withResponse(testContext, body, init)(profile())

      assert.equal(decision.allowed, false)
      assert.equal(decision.allowed === false && decision.retryable, true)
    }
  })

  it('treats an unreachable endpoint as unknown', async (testContext) => {
    testContext.mock.method(globalThis, 'fetch', async () => {
      throw new Error('ECONNREFUSED')
    })

    let check = createAppsScriptAuthorization({
      endpoint: 'https://unreachable.invalid/exec',
      group: `skupina@${DOMAIN}`,
      secret: 'tajne',
    })

    let decision = await check(profile())

    assert.equal(decision.allowed, false)
    assert.equal(decision.allowed === false && decision.retryable, true)
  })

  it('treats a non-JSON body as unknown', async (testContext) => {
    testContext.mock.method(
      globalThis,
      'fetch',
      async () => new Response('<html>Apps Script error</html>'),
    )

    let check = createAppsScriptAuthorization({
      endpoint: 'https://script.google.com/macros/s/x/exec',
      group: `skupina@${DOMAIN}`,
      secret: 'tajne',
    })

    let decision = await check(profile())

    assert.equal(decision.allowed, false)
    assert.equal(decision.allowed === false && decision.retryable, true)
  })

  it('never asks about an unverified e-mail', async (testContext) => {
    let called = testContext.mock.fn(async () => new Response('{}'))
    testContext.mock.method(globalThis, 'fetch', called)

    let check = createAppsScriptAuthorization({
      endpoint: 'https://script.google.com/macros/s/x/exec',
      group: `skupina@${DOMAIN}`,
      secret: 'tajne',
    })

    let decision = await check(profile({ emailVerified: false }))

    assert.equal(decision.allowed, false)
    assert.equal(called.mock.calls.length, 0)
  })

  it('sends the e-mail, group and secret', async (testContext) => {
    let captured: { body?: string } = {}
    testContext.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
      captured.body = String(init.body)
      return new Response(JSON.stringify({ isMember: true, ok: true }))
    })

    let check = createAppsScriptAuthorization({
      endpoint: 'https://script.google.com/macros/s/x/exec',
      group: `skupina@${DOMAIN}`,
      secret: 'tajne',
    })

    await check(profile())

    assert.deepEqual(JSON.parse(String(captured.body)), {
      email: `jan.vzorovy@${DOMAIN}`,
      group: `skupina@${DOMAIN}`,
      secret: 'tajne',
    })
  })
})
