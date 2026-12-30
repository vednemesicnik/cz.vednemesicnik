import {
  ANOTHER_ACCOUNT,
  type FakeConsentMode,
} from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { afterEach, beforeEach, describe, it, type TestContext } from 'remix/test'

import { createSignedInUntilCookie } from '../../../auth/session.server.ts'
import { appAccount } from '../../../data/schema.generated.ts'
import { FAKE_ACCOUNTS } from '../../../fake-people.ts'
import { routes } from '../../../routes.ts'
import { APP_ACCOUNT, ENVIRONMENT, startTestApp } from '../../../test-app.server.ts'

const SETTINGS = routes.settings.index.href()
const CONNECT = routes.settings.account.connect.href()
const CALLBACK = routes.settings.account.callback.href()
const INVOICES = routes.invoices.index.href()
const { administrator, colleague, editor } = FAKE_ACCOUNTS

const NOT_CONNECTED = /Připojte účet fakturace\.app@\./
const DISCONNECTED = /Znovu připojte účet fakturace\.app@\./

type TestApp = Awaited<ReturnType<typeof startTestApp>>
type Browser = ReturnType<TestApp['browser']>

let testApp: TestApp

async function signedIn(account: typeof editor = editor): Promise<Browser> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

/** A page's HTML with every no-break space plain. */
async function htmlOf(answer: Promise<Response>): Promise<string> {
  return (await (await answer).text()).replaceAll(/\u00A0|&nbsp;/g, ' ').replaceAll('\u2060', '')
}

/** The box `#accounts` of Settings. */
async function cardOf(browser: Browser): Promise<string> {
  let html = await htmlOf(browser.get(SETTINGS))
  let from = html.slice(html.indexOf('id="accounts"'))
  return from.slice(0, from.indexOf('</section>'))
}

/** _Připojit účet_ as the page sends it, the consent as `mode` says, and the return. */
async function connect(browser: Browser, mode: FakeConsentMode = 'right-account') {
  testApp.consent.setMode(mode)
  let _csrf = await browser.csrfToken(SETTINGS)
  let toGoogle = await browser.post(CONNECT, { _csrf })
  return browser.get(toGoogle.headers.get('Location') ?? '')
}

let storedAccount = () => testApp.database().findOne(appAccount, { where: { id: 1 } })

/** The recorded connections, oldest first. */
async function connections() {
  let changes = await createSettingsChangeStore(testApp.database()).all()
  return changes
    .filter(({ field }) => field === 'app-account')
    .map(({ by, newValue, oldValue }) => ({ by: by.name, newValue, oldValue }))
    .toReversed()
}

function quiet(testContext: TestContext): void {
  testContext.mock.method(console, 'error', () => {})
  testContext.mock.method(console, 'log', () => {})
}

describe('the account the accountant’s sheet is written as', () => {
  beforeEach(async () => {
    testApp = await startTestApp()
  })

  afterEach(() => testApp.close())

  it('is connected by an administrator, said once, recorded, and its token kept encrypted', async () => {
    let browser = await signedIn()
    let before = await cardOf(browser)
    assert.match(before, /Nepřipojeno/)
    assert.ok(before.includes(`V Googlu vyberte účet ${APP_ACCOUNT}`))

    let returned = await connect(browser)

    assert.equal(returned.headers.get('Location'), `${SETTINGS}#accounts`)
    assert.match(await htmlOf(browser.get(SETTINGS)), /Účet fakturace\.app@ je připojený\./)
    let card = await cardOf(browser)
    assert.match(card, /Připojeno/)
    assert.doesNotMatch(card, /<button/)
    let stored = await storedAccount()
    assert.equal(stored?.email, APP_ACCOUNT)
    assert.equal(stored?.connected_by, editor.email)
    let refreshToken = String(stored?.refresh_token ?? '')
    assert.notEqual(refreshToken, '')
    for (let shown of [refreshToken, Buffer.from(refreshToken, 'base64').toString()]) {
      assert.equal(shown.includes('fake-refresh-token'), false)
    }
    assert.deepEqual(await connections(), [
      { by: editor.name, newValue: APP_ACCOUNT, oldValue: null },
    ])
    let changes = await htmlOf(browser.get(routes.settings.changes.href()))
    let text = changes.replace(/<style.*?<\/style>|<[^>]*>/gs, '')
    assert.ok(text.includes(`Připojen účet ${APP_ACCOUNT}`))
    assert.match(changes, /<h2[^>]*>Účty Fakturace/)
  })

  it('refuses another account and an incomplete permission with the reason, and records nothing', async (testContext) => {
    quiet(testContext)
    let browser = await signedIn()

    await connect(browser, 'another-account')
    assert.ok((await cardOf(browser)).includes(`Účet ${ANOTHER_ACCOUNT} připojit nejde.`))
    assert.equal((await cardOf(browser)).includes(ANOTHER_ACCOUNT), false)
    for (let mode of ['missing-permission', 'cancelled'] as const) {
      await connect(browser, mode)
      assert.match(await cardOf(browser), /Povolte v Googlu aplikaci pracovat s tabulkami/, mode)
    }
    await connect(browser, 'fails')
    assert.match(await cardOf(browser), /Zkuste účet připojit znovu\./)

    assert.equal(await storedAccount(), null)
    assert.deepEqual(await connections(), [])
  })

  it('tells an administrator over every page until it is connected, and nobody else', async () => {
    let browser = await signedIn()
    let invoices = await htmlOf(browser.get(INVOICES))
    assert.match(invoices, NOT_CONNECTED)
    assert.ok(invoices.search(NOT_CONNECTED) < invoices.indexOf('<h1'), 'above the title')
    assert.match(invoices, /href="\/settings#accounts"[^>]*>Do Nastavení/)
    assert.match(await htmlOf(browser.get(SETTINGS)), /href="#accounts"[^>]*>Přejít k účtu/)
    let _csrf = await browser.csrfToken(SETTINGS)
    let refused = browser.post(routes.settings.access.add.href(), { _csrf, kind: 'administrator' })
    assert.match(await htmlOf(refused), /href="#accounts"[^>]*>Přejít k účtu/)
    let changes = await htmlOf(browser.get(routes.settings.changes.href()))
    assert.match(changes, /href="\/settings#accounts"[^>]*>Do Nastavení/)
    let member = await signedIn(colleague)
    assert.doesNotMatch(await htmlOf(member.get(INVOICES)), NOT_CONNECTED)

    await connect(browser)
    await testApp.refreshAccount()
    assert.doesNotMatch(await htmlOf(browser.get(INVOICES)), NOT_CONNECTED)

    testApp.consent.revokeTokens()
    await testApp.refreshAccount()
    assert.match(await htmlOf(browser.get(INVOICES)), DISCONNECTED)
    assert.match(await cardOf(browser), /Odpojeno.*Připojit znovu/s)
    assert.doesNotMatch(await htmlOf(member.get(INVOICES)), DISCONNECTED)

    await connect(browser)
    assert.equal((await connections()).length, 2)
  })

  it('lets the sheet be written once it is connected', async (testContext) => {
    quiet(testContext)
    let browser = await signedIn()
    await testApp.runJob('accounting')
    assert.equal(testApp.sheet.writes, 0)
    assert.match(await textOf(browser.get(SETTINGS)), /Aktuální k(<[^>]*>)+Zatím neověřeno\./)

    await connect(browser)
    await testApp.runJob('accounting')
    assert.equal(testApp.sheet.writes, 1)
    assert.ok(testApp.sheet.tabs.size > 0)
    assert.match(
      await textOf(browser.get(SETTINGS)),
      /Aktuální k(<[^>]*>)+\d+\. \d+\. \d{4}, \d+:\d\d/,
    )
  })

  it('is an administrator’s alone, on the way there and back', async () => {
    let member = await signedIn(colleague)
    let _csrf = await member.csrfToken(routes.signature.index.href())

    assert.equal((await member.post(CONNECT, { _csrf })).headers.get('Location'), INVOICES)
    assert.equal((await member.get(CALLBACK)).status, 404)
    assert.equal((await member.get(SETTINGS)).status, 404)
    assert.equal(await storedAccount(), null)
  })

  it('is connected by somebody who administers and sees no invoices', async () => {
    await connect(await signedIn(administrator))
    assert.equal((await storedAccount())?.connected_by, administrator.email)
  })

  it('sends a sign-in that ran out at Google back to Settings, not to the spent callback', async () => {
    let browser = testApp.browser()
    let past = Temporal.Now.instant().subtract({ hours: 1 })
    browser.keepCookie(await createSignedInUntilCookie(ENVIRONMENT).serialize(past.toString()))

    let response = await browser.get(`${CALLBACK}?code=spent&state=gone`)

    let query = new URLSearchParams({ redirectTo: SETTINGS, error: 'expired' })
    assert.equal(response.headers.get('Location'), `${routes.auth.signIn.href()}?${query}`)
  })
})
