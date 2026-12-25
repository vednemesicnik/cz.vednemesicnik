import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, it, type TestContext } from 'remix/test'

import {
  ANOTHER_ACCOUNT,
  type FakeConsentMode,
} from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import { createSignedInUntilCookie } from '../../../auth/session.server.ts'
import { APP_ACCOUNT_SCOPES } from '../../../domain/app-account.ts'
import { stamp } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import {
  APP_ACCOUNT,
  ENVIRONMENT,
  EVA,
  MARIE,
  startTestApp,
  type TestApp,
  textOf,
} from '../../../test-app.server.ts'

const SETTINGS_PATH = routes.settings.index.href()
const CONNECT_PATH = routes.settings.account.connect.href()
const CALLBACK_PATH = routes.settings.account.callback.href()

const NOT_CONNECTED_BANNER = /Připojte účet schuzky\.app@\. Bez něj se u termínů/
const DISCONNECTED_BANNER = /Znovu připojte účet schuzky\.app@\. Bez něj se u termínů/

let testApp: TestApp

type Browser = ReturnType<TestApp['browser']>

async function signedIn(account = MARIE): Promise<Browser> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

/** _Připojit účet_ as the page sends it, the consent as `mode` says, and the return. */
async function connect(browser: Browser, mode: FakeConsentMode = 'right-account') {
  testApp.consent.setMode(mode)
  let token = await browser.csrfToken(SETTINGS_PATH)
  let toGoogle = await browser.post(CONNECT_PATH, { _csrf: token })
  return browser.get(toGoogle.headers.get('Location') ?? '')
}

/** The page's `#accounts`, cut where the next part begins. */
function accountsOf(html: string): string {
  let from = html.slice(html.indexOf('id="accounts"'))
  return from.slice(0, from.indexOf('</section>'))
}

async function accountsHtml(browser: Browser): Promise<string> {
  return accountsOf(await textOf(browser.get(SETTINGS_PATH)))
}

/** The stored row, or `undefined` while the account was never connected. */
function storedAccount(): Record<string, unknown> | undefined {
  let database = new DatabaseSync(testApp.databaseFile)
  try {
    return database.prepare('SELECT * FROM app_account').get()
  } finally {
    database.close()
  }
}

/** The lines the app writes to the error log; they are kept off the suite's output. */
function errorLines(testContext: TestContext): string[] {
  let lines: string[] = []
  testContext.mock.method(console, 'error', (line: unknown) => lines.push(String(line)))
  return lines
}

describe('Účty Schůzek (16a, 16c)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('account')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('shows the account not connected and the mailbox without a state', async () => {
    let html = await accountsHtml(await signedIn())

    assert.match(html, /Účty Schůzek/)
    assert.ok(html.includes(APP_ACCOUNT))
    assert.match(html, /Nepřipojeno/)
    assert.match(html, /Připojit účet/)
    assert.match(html, /V Googlu vyberte účet schuzky\.app@vednemesicnik\.test/)

    let mailbox = html.slice(html.indexOf('schuzky@'))
    assert.match(mailbox, /Z této adresy odcházejí e-maily Schůzek\./)
    assert.doesNotMatch(mailbox, /řipojeno|<button/)
  })

  it('connects the account, says so once and lands on the card', async () => {
    let browser = await signedIn()

    let response = await connect(browser)

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), '/settings#accounts')
    let html = await textOf(browser.get(SETTINGS_PATH))
    assert.match(html, /Účet schuzky\.app@ je připojený\./)
    assert.doesNotMatch(html, /Bez něj se u termínů/)
    let card = accountsOf(html)
    assert.match(card, /Připojeno/)
    assert.match(card, /Pod tímto účtem aplikace čte volno a obsazeno/)
    assert.doesNotMatch(card, /<button/)
    assert.doesNotMatch(await textOf(browser.get(SETTINGS_PATH)), /je připojený\./)

    let stored = storedAccount()
    assert.equal(stored?.['email'], APP_ACCOUNT)
    assert.equal(stored?.['connected_by'], MARIE.email)
  })

  it('stores the refresh token encrypted', async () => {
    await connect(await signedIn())

    let token = String(storedAccount()?.['refresh_token'])
    assert.notEqual(token, '')
    assert.equal(token.includes('fake-refresh-token'), false)
    assert.equal(Buffer.from(token, 'base64').toString().includes('fake-refresh-token'), false)
  })

  it('refuses another account, names it once and stores nothing', async () => {
    let browser = await signedIn()

    let response = await connect(browser, 'another-account')

    assert.equal(response.headers.get('Location'), '/settings#accounts')
    let html = await accountsHtml(browser)
    assert.ok(
      html.includes(
        `Vyberte v Googlu účet ${APP_ACCOUNT}. Účet ${ANOTHER_ACCOUNT} připojit nejde.`,
      ),
    )
    assert.match(html, /data-tone="error"/)
    assert.match(html, /Nepřipojeno/)
    assert.equal(storedAccount(), undefined)
    assert.equal((await accountsHtml(browser)).includes(ANOTHER_ACCOUNT), false)
  })

  it('says a missing permission and a cancelled consent alike, and logs which it was', async (testContext) => {
    let lines = errorLines(testContext)
    let browser = await signedIn()

    for (let mode of ['missing-permission', 'cancelled'] as const) {
      await connect(browser, mode)
      let html = await accountsHtml(browser)
      assert.match(html, /Povolte v Googlu aplikaci pracovat s kalendáři a adresářem\./, mode)
      assert.equal(storedAccount(), undefined, mode)
    }

    assert.deepEqual(lines, [
      '[account] connecting the account did not finish: Google did not grant https://www.googleapis.com/auth/calendar.events',
      '[account] connecting the account did not finish: access_denied',
    ])
  })

  it('asks to try again after a return that did not finish', async (testContext) => {
    errorLines(testContext)
    let browser = await signedIn()
    await connect(browser, 'fails')

    assert.match(await accountsHtml(browser), /Zkuste účet připojit znovu\./)
    assert.equal(storedAccount(), undefined)
  })

  it('stores nothing without a refresh token and logs why', async (testContext) => {
    let lines = errorLines(testContext)
    testContext.mock.method(testApp.consent.consent, 'finish', async () => ({
      ok: true,
      returned: {
        claims: { email: APP_ACCOUNT, email_verified: true },
        refreshToken: undefined,
        scopes: APP_ACCOUNT_SCOPES,
      },
    }))
    let browser = await signedIn()
    await connect(browser)

    assert.match(await accountsHtml(browser), /Zkuste účet připojit znovu\./)
    assert.equal(storedAccount(), undefined)
    assert.match(lines.join('\n'), /^\[account\] .*Google sent no refresh token/)
  })

  it('leaves a connected account as it was after every refusal, and says it still is', async (testContext) => {
    errorLines(testContext)
    let browser = await signedIn()
    /* The card has no button once connected, so the attempts come from a page drawn before. */
    let token = await browser.csrfToken(SETTINGS_PATH)
    await connect(browser)
    let stored = storedAccount()

    for (let mode of ['another-account', 'missing-permission', 'cancelled', 'fails'] as const) {
      testApp.consent.setMode(mode)
      let toGoogle = await browser.post(CONNECT_PATH, { _csrf: token })
      await browser.get(toGoogle.headers.get('Location') ?? '')

      assert.deepEqual(storedAccount(), stored, mode)
      let html = await accountsHtml(browser)
      assert.match(html, /Účet schuzky\.app@ už je připojený\. Váš pokus o připojení se nepodařil/)
      assert.match(html, /data-tone="info"/)
    }
  })

  it('turns Odpojeno once Google stops accepting the token, until it is connected again', async () => {
    let browser = await signedIn()
    await connect(browser)
    await testApp.app.refreshAccount()
    assert.match(await accountsHtml(browser), /Připojeno/)

    testApp.consent.revokeTokens()
    await testApp.app.refreshAccount()

    let html = await textOf(browser.get(SETTINGS_PATH))
    assert.match(html, DISCONNECTED_BANNER)
    let card = accountsOf(html)
    assert.match(card, /Odpojeno/)
    assert.match(card, /Připojte účet znovu, aby aplikace mohla/)
    assert.match(card, /Připojit znovu/)

    await connect(browser)
    await testApp.app.refreshAccount()
    let mended = await textOf(browser.get(SETTINGS_PATH))
    assert.match(accountsOf(mended), /Připojeno/)
    assert.doesNotMatch(mended, /Bez něj se u termínů/)
  })

  it('is an administrator’s alone, on the way there and back', async () => {
    let eva = await signedIn(EVA)
    let token = await eva.csrfToken(routes.home.href())

    assert.equal((await eva.post(CONNECT_PATH, { _csrf: token })).headers.get('Location'), '/')
    assert.match(await textOf(eva.get('/')), /Už nemáte oprávnění správce\./)
    assert.equal((await eva.get(CALLBACK_PATH)).headers.get('Location'), '/')
    assert.equal(storedAccount(), undefined)
  })

  it('refuses a forged form', async () => {
    let browser = await signedIn()
    assert.equal((await browser.post(CONNECT_PATH, { _csrf: 'forged' })).status, 403)
    assert.equal(
      (await browser.post(CONNECT_PATH, {}, 'https://elsewhere.external.test')).status,
      403,
    )
  })

  it('sends a sign-in that ran out at Google back to Settings, not to the spent callback', async () => {
    let browser = await signedIn()
    browser.forgetCookie('schuzky_session')
    let past = Temporal.Now.instant().subtract({ hours: 1 })
    browser.keepCookie(await createSignedInUntilCookie(ENVIRONMENT).serialize(stamp(past)))

    let response = await browser.get(`${CALLBACK_PATH}?code=spent&state=gone`)

    let query = new URLSearchParams({ redirectTo: SETTINGS_PATH, error: 'expired' })
    assert.equal(response.headers.get('Location'), `${routes.signIn.href()}?${query}`)
    assert.equal(storedAccount(), undefined)
  })
})

describe('the banner of the app’s account (16c)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('account-banner')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('stands over every screen of an administrator, with the way to the card', async () => {
    let browser = await signedIn()

    let home = await textOf(browser.get(routes.home.href()))
    assert.match(home, NOT_CONNECTED_BANNER)
    assert.match(home, /data-tone="warning"/)
    assert.match(home, /href="\/settings#accounts"[^>]*>Do Nastavení/)

    /* The jobs are a part of Settings, but the card is not on their page. */
    let jobs = await textOf(browser.get(routes.settings.jobs.index.href()))
    assert.match(jobs, /href="\/settings#accounts"[^>]*>Do Nastavení/)

    let settings = await textOf(browser.get(SETTINGS_PATH))
    assert.match(settings, /href="#accounts"[^>]*>Přejít k účtu/)
    assert.doesNotMatch(settings, /Do Nastavení/)
  })

  it('is an error once the account was disconnected', async () => {
    let browser = await signedIn()
    await connect(browser)
    testApp.consent.revokeTokens()
    await testApp.app.refreshAccount()

    let home = await textOf(browser.get(routes.home.href()))
    assert.match(home, DISCONNECTED_BANNER)
    assert.match(home, /data-tone="error"/)
  })

  it('is never shown to anybody else', async () => {
    let eva = await signedIn(EVA)
    assert.doesNotMatch(await textOf(eva.get(routes.home.href())), /Bez něj se u termínů/)
  })
})
