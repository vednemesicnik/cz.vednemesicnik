import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createFakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { describe, it } from 'remix/test'

import { APP_ACCOUNT_SCOPES } from '../../../domain/app-account.ts'
import type { Environment } from '../../../environment.server.ts'
import { routes } from '../../../routes.ts'
import { createSchuzky } from '../../../schuzky.server.ts'
import {
  APP_ACCOUNT,
  browserOf,
  ENVIRONMENT,
  MARIE,
  ORIGIN,
  textOf,
} from '../../../test-app.server.ts'

const SETTINGS_PATH = routes.settings.index.href()
const CALLBACK_PATH = routes.settings.account.callback.href()

/** Runs `check` in an administrator's browser on the app with Google's own consent. */
async function withGoogleConsent(
  client: Environment,
  check: (browser: ReturnType<typeof browserOf>) => Promise<void>,
): Promise<void> {
  let google = createFakeGoogle(MARIE)
  let app = await createSchuzky(
    { ...ENVIRONMENT, ...client, DATABASE_PATH: ':memory:' },
    { fakeGoogle: google },
  )
  try {
    let browser = browserOf(app, google)
    await browser.signIn(MARIE)
    await check(browser)
  } finally {
    await app.close()
  }
}

async function connect(browser: ReturnType<typeof browserOf>): Promise<string> {
  let token = await browser.csrfToken(SETTINGS_PATH)
  let response = await browser.post(routes.settings.account.connect.href(), { _csrf: token })
  return response.headers.get('Location') ?? ''
}

const CLIENT = { GOOGLE_CLIENT_ID: 'fake-client', GOOGLE_CLIENT_SECRET: 'fake-secret' }

describe('Google’s consent for the app’s account', () => {
  it('asks for the expected account and for nothing but the permissions the app needs', async () => {
    await withGoogleConsent(CLIENT, async (browser) => {
      let address = new URL(await connect(browser))

      assert.equal(address.host, 'accounts.google.com')
      let asked = address.searchParams
      assert.equal(asked.get('redirect_uri'), `${ORIGIN}${CALLBACK_PATH}`)
      assert.equal(asked.get('login_hint'), APP_ACCOUNT)
      assert.equal(asked.get('access_type'), 'offline')
      assert.equal(asked.get('prompt'), 'consent')
      assert.deepEqual(asked.get('scope')?.split(' '), ['openid', 'email', ...APP_ACCOUNT_SCOPES])
    })
  })

  it('tells a cancelled consent from a return that cannot be finished', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await withGoogleConsent(CLIENT, async (browser) => {
      await connect(browser)
      let cancelled = await browser.get(`${CALLBACK_PATH}?error=access_denied`)
      assert.equal(cancelled.headers.get('Location'), '/settings#accounts')
      assert.match(await textOf(browser.get(SETTINGS_PATH)), /Povolte v Googlu aplikaci/)

      /* A state no consent of this browser began with. */
      await connect(browser)
      await browser.get(`${CALLBACK_PATH}?code=somebody-elses&state=forged`)
      assert.match(await textOf(browser.get(SETTINGS_PATH)), /Zkuste účet připojit znovu\./)
    })
  })

  it('asks to try again where no client is configured', async () => {
    await withGoogleConsent({}, async (browser) => {
      assert.equal(await connect(browser), '/settings#accounts')
      assert.match(await textOf(browser.get(SETTINGS_PATH)), /Zkuste účet připojit znovu\./)
    })
  })
})
