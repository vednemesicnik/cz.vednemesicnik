import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { PAGE_REQUEST, readErrorPage } from '@vednemesicnik/server-kit/fixtures/error-page.ts'
import {
  createTestBrowser,
  type TestBrowser,
} from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { STAMP_FIELD } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { FORM_STAMP_PURPOSE } from './domain/request-form.ts'
import { type Environment, sessionSecrets } from './environment.server.ts'
import { errorWay } from './error-way.tsx'
import { routes } from './routes.ts'
import { createZadosti, type Zadosti } from './zadosti.server.ts'

const ORIGIN = 'http://127.0.0.1:44210'
const MARIE: FakeAccount = {
  email: 'marie.horakova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Marie Horáková',
}
const ENVIRONMENT: Environment = {
  ADMIN_EMAIL: MARIE.email,
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  DATABASE_PATH: ':memory:',
  NODE_ENV: 'test',
}
const FORM = routes.form.account.index.href()
const REQUESTS = { href: '/', label: 'Na žádosti' }

let app: Zadosti
let browser: TestBrowser

describe('the error pages of Žádosti', () => {
  beforeEach(async () => {
    let google = createFakeGoogle(MARIE)
    app = await createZadosti(ENVIRONMENT, { fakeGoogle: google })
    browser = createTestBrowser({
      fetch: (request) => app.fetch(request),
      origin: ORIGIN,
      signIn: {
        google,
        page: routes.admin.signIn.href(),
        start: routes.admin.google.start.href(),
      },
    })
  })
  afterEach(() => app.close())

  it('points somebody without an account to the form at an address the app does not know', async () => {
    let page = await readErrorPage(browser.get('/code', PAGE_REQUEST))
    assert.equal(page.status, 404)
    assert.equal(page.title, 'Stránka nenalezena · Žádosti')
    assert.deepEqual(page.links, [REQUESTS, { href: FORM, label: 'Požádejte o něj.' }])
    assert.match(page.text, /Nemáte účet na doméně spolku\? Požádejte o něj\./)
  })

  it('keeps an applicant among the public forms', async () => {
    let page = await readErrorPage(browser.get('/form/nothing-here', PAGE_REQUEST))
    assert.equal(page.status, 404)
    assert.deepEqual(page.links, [{ href: FORM, label: 'Na formulář žádosti' }])
  })

  it('sends a donor nowhere while nobody handles donations, and to their form once somebody does', async () => {
    let form = routes.form.donation.index.href()
    let closed = await readErrorPage(browser.get(form, PAGE_REQUEST))
    assert.equal(closed.status, 404)
    assert.deepEqual(closed.links, [])
    let refused = errorWay({
      isWrite: true,
      status: 403,
      url: new URL(routes.form.donation.verify.href(), ORIGIN),
    })
    assert.equal(refused.link?.href, form)
  })

  it('draws a request that is not there, and a form that was refused', async () => {
    await browser.signIn(MARIE)
    let missing = routes.admin.requests.show.href({ id: newRowId() })
    assert.equal((await readErrorPage(browser.get(missing, PAGE_REQUEST))).status, 404)

    let refused = await readErrorPage(
      browser.request(routes.admin.signOut.href(), {
        body: new URLSearchParams({ _csrf: 'stale' }),
        headers: PAGE_REQUEST,
        method: 'POST',
      }),
    )
    assert.equal(refused.status, 403)
    assert.equal(refused.title, 'Akce se neprovedla · Žádosti')
    assert.deepEqual(refused.links, [REQUESTS])
  })

  it('leaves a script and another app the bare answer', async () => {
    let response = await browser.get('/code', { Accept: '*/*' })
    assert.equal(response.status, 404)
    assert.match(response.headers.get('Content-Type') ?? '', /^text\/plain/)

    let api = await browser.request(routes.api.portal.waiting.href(), {
      headers: { Accept: '*/*' },
      method: 'POST',
    })
    assert.equal(api.status, 404)
    assert.doesNotMatch(api.headers.get('Content-Type') ?? '', /html/)
  })

  it('keeps an applicant on the page of the form when sending it fails', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await app.close()

    let opened = await readErrorPage(browser.get('/', PAGE_REQUEST))
    assert.equal(opened.status, 500)
    assert.deepEqual(opened.links, [{ href: '', label: 'Zkusit znovu' }])

    let sent = await readErrorPage(
      browser.request(routes.form.account.create.href(), {
        body: new URLSearchParams({
          /* Drawn an hour ago, so the send is not refused as too fast. */
          [STAMP_FIELD]: signFormStamp(
            FORM_STAMP_PURPOSE,
            sessionSecrets(ENVIRONMENT),
            Temporal.Now.instant().subtract({ hours: 1 }),
          ),
          email: 'petr.maly@external.test',
          firstName: 'Petr',
          lastName: 'Malý',
          role: 'member',
        }),
        headers: PAGE_REQUEST,
        method: 'POST',
      }),
    )
    assert.equal(sent.status, 500)
    assert.equal(sent.title, 'Odeslání není potvrzené · Žádosti')
    assert.deepEqual(sent.links, [])
  })

  it('does not tell an applicant to ask for a code again, which would mail another', () => {
    let isResendable = (path: string) =>
      errorWay({ isWrite: true, status: 500, url: new URL(path, 'http://localhost') }).isResendable
    assert.equal(isResendable(routes.form.account.resend.href()), false)
    assert.equal(isResendable(routes.form.account.create.href()), true)
  })
})
