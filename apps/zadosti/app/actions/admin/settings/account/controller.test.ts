import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  ANOTHER_ACCOUNT,
  type FakeConsentMode,
} from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import { afterEach, beforeEach, describe, it, type TestContext } from 'remix/test'

import { appAccount } from '../../../../data/schema.generated.ts'
import { startMemberships, VERA } from '../../../../fixtures/memberships.ts'
import { APP_ACCOUNT, MARIE, type QueueApp } from '../../../../fixtures/queue-app.ts'
import { routes } from '../../../../routes.ts'

const SETTINGS = routes.admin.settings.index.href()
const CONNECT = routes.admin.settings.account.connect.href()
const CHANGES = routes.admin.settings.changes.href()
const CALLBACK = routes.admin.settings.account.callback.href()
const QUEUES = routes.admin.requests.index.href()

const NOT_CONNECTED = /Připojte účet zadosti\.app@\. Bez něj nejde zapsat přijetí/
const DISCONNECTED = /Znovu připojte účet zadosti\.app@\. Bez něj nejde zapsat přijetí/

type Browser = ReturnType<QueueApp['browser']>

let zadosti: QueueApp

/** A page's HTML with every no-break space plain. */
async function htmlOf(answer: Promise<Response>): Promise<string> {
  return (await (await answer).text()).replaceAll(/\u00A0|&nbsp;/g, ' ')
}

/** The box `#accounts` of Settings. */
async function cardOf(browser: Browser): Promise<string> {
  let html = await htmlOf(browser.get(SETTINGS))
  let from = html.slice(html.indexOf('id="accounts"'))
  return from.slice(0, from.indexOf('</section>'))
}

/** _Připojit účet_ as the page sends it, the consent as `mode` says, and the return. */
async function connect(browser: Browser, mode: FakeConsentMode = 'right-account') {
  zadosti.consent.setMode(mode)
  let token = await browser.csrfToken(SETTINGS)
  let toGoogle = await browser.post(CONNECT, { _csrf: token })
  return browser.get(toGoogle.headers.get('Location') ?? '')
}

function quiet(testContext: TestContext): void {
  testContext.mock.method(console, 'error', () => {})
}

describe('the account an admission is filed as (20f, 20z)', () => {
  beforeEach(async () => {
    zadosti = await startMemberships()
  })

  afterEach(() => zadosti.stop())

  let storedAccount = () => zadosti.database.findOne(appAccount, { where: { id: 1 } })

  it('is connected by the administrator, said once, and its token kept encrypted', async () => {
    let browser = await zadosti.signedIn(MARIE)
    let before = await cardOf(browser)
    assert.match(before, /Nepřipojeno/)
    assert.match(before, /zadosti@.*odcházejí všechny e-maily aplikace Žádosti/s)
    assert.match(before, /V Googlu vyberte účet zadosti\.app@vednemesicnik\.test/)

    let returned = await connect(browser)

    assert.equal(returned.headers.get('Location'), `${SETTINGS}#accounts`)
    assert.match(await htmlOf(browser.get(SETTINGS)), /Účet zadosti\.app@ je připojený\./)
    let card = await cardOf(browser)
    assert.match(card, /Připojeno/)
    assert.doesNotMatch(card, /<button/)
    let stored = await storedAccount()
    assert.equal(stored?.email, APP_ACCOUNT)
    assert.equal(stored?.connected_by, MARIE.email)
    let refreshToken = String(stored?.refresh_token ?? '')
    assert.notEqual(refreshToken, '')
    for (let shown of [refreshToken, Buffer.from(refreshToken, 'base64').toString()]) {
      assert.equal(shown.includes('fake-refresh-token'), false)
    }
  })

  it('is a change of Settings: who connected it, and again only after Google ended it', async () => {
    let browser = await zadosti.signedIn(MARIE)
    await connect(browser)
    await connect(browser)
    let changes = await htmlOf(browser.get(CHANGES))
    let text = changes.replace(/<style.*?<\/style>|<[^>]*>/gs, '').replaceAll('\u2060', '')
    assert.ok(text.includes(`Připojen účet ${APP_ACCOUNT}`))
    assert.equal(text.split('Připojen účet').length, 2)
    assert.match(changes, /<h2[^>]*>Účty aplikace Žádosti/)

    zadosti.consent.revokeTokens()
    await zadosti.app.refreshAccount()
    await connect(browser)
    assert.equal((await htmlOf(browser.get(CHANGES))).split('Připojen účet').length, 3)
  })

  it('refuses another account and an incomplete permission with the reason', async (testContext) => {
    quiet(testContext)
    let browser = await zadosti.signedIn(MARIE)

    await connect(browser, 'another-account')
    let refused = await cardOf(browser)
    assert.ok(refused.includes(`Účet ${ANOTHER_ACCOUNT} připojit nejde.`))
    assert.equal((await cardOf(browser)).includes(ANOTHER_ACCOUNT), false)

    for (let mode of ['missing-permission', 'cancelled'] as const) {
      await connect(browser, mode)
      assert.match(await cardOf(browser), /Povolte v Googlu aplikaci pracovat se soubory/, mode)
    }
    await connect(browser, 'fails')
    assert.match(await cardOf(browser), /Zkuste účet připojit znovu\./)
    assert.equal(await storedAccount(), null)
  })

  it('tells the administrator over every page until it is connected, and nobody else', async () => {
    let browser = await zadosti.signedIn(MARIE)
    let queue = await htmlOf(browser.get(QUEUES))
    assert.match(queue, NOT_CONNECTED)
    assert.match(queue, /href="\/settings#accounts"[^>]*>Do Nastavení/)
    assert.match(await htmlOf(browser.get(SETTINGS)), /href="#accounts"[^>]*>Přejít k účtu/)
    let vera = await zadosti.signedIn(VERA)
    assert.doesNotMatch(await htmlOf(vera.get(QUEUES)), NOT_CONNECTED)

    await connect(browser)
    await zadosti.app.refreshAccount()
    assert.doesNotMatch(await htmlOf(browser.get(QUEUES)), /Bez něj nejde/)

    zadosti.consent.revokeTokens()
    await zadosti.app.refreshAccount()
    assert.match(await htmlOf(browser.get(QUEUES)), DISCONNECTED)
    assert.match(await cardOf(browser), /Odpojeno.*Připojit znovu/s)
    assert.doesNotMatch(await htmlOf(vera.get(QUEUES)), DISCONNECTED)
  })

  it('is the administrator’s alone, on the way there and back', async () => {
    let vera = await zadosti.signedIn(VERA)
    let token = await vera.csrfToken(QUEUES)
    assert.equal((await vera.post(CONNECT, { _csrf: token })).status, 404)
    assert.equal((await vera.get(CALLBACK)).status, 404)

    let stranger = zadosti.browser()
    let toSignIn = (await stranger.get(`${CALLBACK}?code=spent`)).headers.get('Location') ?? ''
    assert.equal(new URL(toSignIn, 'http://127.0.0.1').searchParams.get('redirectTo'), SETTINGS)
    assert.equal(await storedAccount(), null)
  })

  it('refuses a forged form', async () => {
    let browser = await zadosti.signedIn(MARIE)
    assert.equal((await browser.post(CONNECT, { _csrf: 'forged' })).status, 403)
  })
})

describe('the account before the kind has a group', () => {
  it('can be connected ahead, with no banner over the pages', async () => {
    zadosti = await startMemberships({ hasGroup: false })
    try {
      let browser = await zadosti.signedIn(MARIE)
      assert.match(await cardOf(browser), /Připojit účet/)
      assert.doesNotMatch(await htmlOf(browser.get(QUEUES)), NOT_CONNECTED)
    } finally {
      await zadosti.stop()
    }
  })
})
