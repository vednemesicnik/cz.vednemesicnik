import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createTestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createFakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { describe, it } from 'remix/test'

import { APP_ACCOUNT, ENVIRONMENT, MARIE, ORIGIN } from '../../../../fixtures/queue-app.ts'
import { routes } from '../../../../routes.ts'
import { createZadosti } from '../../../../zadosti.server.ts'

const { connect, callback } = routes.admin.settings.account

describe('Google’s consent for the app’s account', () => {
  it('asks for the expected account and for nothing but the permission the app needs', async () => {
    let google = createFakeGoogle(MARIE)
    let app = await createZadosti(
      {
        ...ENVIRONMENT,
        DATABASE_PATH: ':memory:',
        GOOGLE_CLIENT_ID: 'fake-client',
        GOOGLE_CLIENT_SECRET: 'fake-secret',
      },
      { fakeGoogle: google },
    )
    try {
      let browser = createTestBrowser({
        fetch: (request) => app.fetch(request),
        origin: ORIGIN,
        signIn: {
          google,
          page: routes.admin.signIn.href(),
          start: routes.admin.google.start.href(),
        },
      })
      await browser.signIn()
      let token = await browser.csrfToken(routes.admin.settings.index.href())
      let toGoogle = await browser.post(connect.href(), { _csrf: token })
      let address = new URL(toGoogle.headers.get('Location') ?? '')

      assert.equal(address.host, 'accounts.google.com')
      let asked = address.searchParams
      assert.equal(asked.get('redirect_uri'), `${ORIGIN}${callback.href()}`)
      assert.equal(asked.get('login_hint'), APP_ACCOUNT)
      assert.equal(asked.get('access_type'), 'offline')
      assert.equal(asked.get('scope'), 'openid email https://www.googleapis.com/auth/drive')
    } finally {
      await app.close()
    }
  })
})
