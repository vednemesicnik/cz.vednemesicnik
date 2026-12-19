import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { createGoogleProvider, failedFinishLine, googleProfile } from './google.server.ts'

describe('createGoogleProvider', () => {
  it('has no provider without a client', () => {
    let provider = createGoogleProvider({
      callbackPath: '/auth/google/callback',
      credentials: null,
      origin: 'http://localhost:44100',
    })
    assert.equal(provider('vednemesicnik.test'), null)
  })

  it('builds the provider once for each domain', () => {
    let provider = createGoogleProvider({
      callbackPath: '/auth/google/callback',
      credentials: { clientId: 'id', clientSecret: 'secret' },
      origin: 'http://localhost:44100',
    })
    let first = provider('vednemesicnik.test')
    assert.ok(first !== null)
    assert.equal(provider('vednemesicnik.test'), first)
    assert.notEqual(provider('external.test'), first)
  })

  it('builds another provider for the silent prompt, and the chooser is the default', () => {
    let provider = createGoogleProvider({
      callbackPath: '/auth/google/callback',
      credentials: { clientId: 'id', clientSecret: 'secret' },
      origin: 'http://localhost:44100',
    })
    let chooser = provider('vednemesicnik.test')
    assert.equal(provider('vednemesicnik.test', 'select_account'), chooser)
    assert.notEqual(provider('vednemesicnik.test', 'none'), chooser)
  })
})

describe('googleProfile', () => {
  it('reads the claims it trusts and nothing of another type', () => {
    assert.deepEqual(
      googleProfile({
        email: 'eva@vednemesicnik.test',
        email_verified: true,
        hd: 'vednemesicnik.test',
        name: 'Eva',
      }),
      {
        email: 'eva@vednemesicnik.test',
        emailVerified: true,
        hostedDomain: 'vednemesicnik.test',
        name: 'Eva',
      },
    )
    assert.deepEqual(googleProfile({ email: 3, email_verified: 'true', name: '' }), {
      email: '',
      emailVerified: false,
      hostedDomain: null,
      name: null,
    })
  })
})

describe('failedFinishLine', () => {
  it('is one line of at most 200 characters', () => {
    let line = failedFinishLine(new Error(`a\nb\u2028c${'x'.repeat(300)}`))
    assert.equal(line.startsWith('a b c'), true)
    assert.equal(line.length, 200)
    assert.equal(failedFinishLine('not an error'), 'unknown error')
  })
})
