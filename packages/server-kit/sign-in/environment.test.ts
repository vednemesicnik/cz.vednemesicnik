import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import {
  appOrigin,
  authorizedDomain,
  googleCredentials,
  groupMembershipEndpoint,
  sessionSecrets,
} from './environment.ts'

describe('sign-in variables', () => {
  it('refuse the development fallbacks when NODE_ENV is missing', () => {
    assert.throws(() => sessionSecrets({}), {
      message: 'Chybí povinná proměnná prostředí SESSION_SECRET.',
    })
    assert.throws(() => appOrigin({}, 'http://localhost:44100'), {
      message: 'Chybí povinná proměnná prostředí APP_ORIGIN.',
    })
    assert.throws(() => googleCredentials({}), {
      message: 'Chybí povinná proměnná prostředí GOOGLE_CLIENT_ID.',
    })
    assert.throws(() => groupMembershipEndpoint({}), {
      message: 'Chybí povinná proměnná prostředí GAS_GROUP_MEMBERSHIP_SECRET.',
    })
  })

  it('keep the development fallbacks when NODE_ENV asks for them', () => {
    let development = { NODE_ENV: 'development' }
    assert.deepEqual(sessionSecrets(development), ['development-only-session-secret'])
    assert.equal(appOrigin(development, 'http://localhost:44100'), 'http://localhost:44100')
    assert.equal(googleCredentials(development), null)
    assert.equal(authorizedDomain(development), '')
    assert.equal(groupMembershipEndpoint(development), null)
    assert.equal(
      groupMembershipEndpoint({
        ...development,
        GAS_GROUP_MEMBERSHIP_URL: 'https://script.test/exec',
      }),
      null,
    )
    assert.deepEqual(
      groupMembershipEndpoint({
        ...development,
        GAS_GROUP_MEMBERSHIP_SECRET: 'secret',
        GAS_GROUP_MEMBERSHIP_URL: 'https://script.test/exec',
      }),
      { secret: 'secret', url: 'https://script.test/exec' },
    )
  })

  it('split the secrets of a rotation and lower the domain', () => {
    assert.deepEqual(sessionSecrets({ NODE_ENV: 'test', SESSION_SECRET: 'new,old' }), [
      'new',
      'old',
    ])
    assert.equal(
      authorizedDomain({ AUTHORIZED_DOMAIN: 'VedneMesicnik.test', NODE_ENV: 'production' }),
      'vednemesicnik.test',
    )
  })
})
