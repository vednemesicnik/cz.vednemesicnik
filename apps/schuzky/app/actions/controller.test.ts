import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { DatabaseSync } from 'node:sqlite'
import { after, before, describe, it } from 'remix/test'

import { createSignedInUntilCookie } from '../auth/session.server.ts'
import { stamp } from '../domain/time.ts'
import { routes } from '../routes.ts'
import {
  ENVIRONMENT,
  EVA,
  JAKUB,
  MARIE,
  ORIGIN,
  PETR,
  startTestApp,
  type TestApp,
} from '../test-app.server.ts'

let testApp: TestApp

function signInAddress(params: Record<string, string>): string {
  return `${routes.signIn.href()}?${new URLSearchParams(params)}`
}

/** The way to Google without a click, coming back to `redirectTo`. */
function silentAddress(redirectTo: string): string {
  return `${routes.google.start.href()}?${new URLSearchParams({ silent: '1', redirectTo })}`
}

describe('the sign-in (10a)', () => {
  before(async () => {
    testApp = await startTestApp('sign-in')
  })

  after(async () => {
    await testApp.close()
  })

  it('sends a visitor without a session to Google silently, keeping where they were headed', async () => {
    let response = await testApp.browser().get(routes.home.href())

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), silentAddress('/'))
  })

  it('draws the card with the wordmark, the domain and the guests’ sentence under it', async () => {
    let html = await (await testApp.browser().get(routes.signIn.href())).text()

    assert.match(html, /Přihlášení do Schůzek/)
    assert.match(html, /data-has-wordmark/)
    assert.match(html, /S&nbsp;účtem @vednemesicnik\.test\.|S účtem @vednemesicnik\.test\./)
    assert.match(html, /Nemáte účet na doméně spolku\?/)
  })

  it('lets any account on the domain in, rotating the id, and lands a member on /', async () => {
    let browser = testApp.browser()
    await browser.get(routes.signIn.href())
    let anonymous = browser.cookie('schuzky_session')

    let response = await browser.signIn(EVA)

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.home.href())
    assert.notEqual(browser.cookie('schuzky_session'), anonymous)
    assert.ok(browser.cookie('schuzky_signed_in_until'))

    let home = await browser.get(routes.home.href())
    assert.equal(home.status, 200)
    let html = await home.text()
    assert.match(html, /Eva Malá/)
    assert.doesNotMatch(html, /Nastavení/)
  })

  it('lands an administrator on the overview, from / as from nowhere', async () => {
    assert.equal(
      (await testApp.browser().signIn(MARIE, '/')).headers.get('Location'),
      routes.home.href(),
    )
    assert.equal(
      (await testApp.browser().signIn(MARIE)).headers.get('Location'),
      routes.home.href(),
    )
  })

  it('follows a redirectTo of the app, and never one elsewhere', async () => {
    let inside = await testApp.browser().signIn(JAKUB, '/settings')
    assert.equal(inside.headers.get('Location'), '/settings')

    let outside = await testApp.browser().signIn(JAKUB, 'https://external.test/')
    assert.equal(outside.headers.get('Location'), routes.home.href())
  })

  it('refuses an account off the domain with the shared sentence', async () => {
    let browser = testApp.browser()
    let response = await browser.signIn(PETR)

    assert.equal(response.headers.get('Location'), signInAddress({ error: 'domain' }))
    let html = await (await browser.get(signInAddress({ error: 'domain' }))).text()
    assert.match(html, /Vyberte účet Google, který spolek založil na doméně @vednemesicnik\.test\./)
    assert.equal(browser.cookie('schuzky_signed_in_until'), undefined)
  })

  it('refuses an account on the domain whose `hd` says otherwise', async () => {
    let response = await testApp.browser().signIn({ ...EVA, hostedDomain: null })

    assert.equal(response.headers.get('Location'), signInAddress({ error: 'domain' }))
  })

  it('tells a return from Google that did not finish to try again', async () => {
    let browser = testApp.browser()
    let response = await browser.signIn(new Error('The fake Google failed on purpose'))

    assert.equal(response.headers.get('Location'), signInAddress({ error: 'oauth' }))
    let html = await (await browser.get(signInAddress({ error: 'oauth' }))).text()
    assert.match(html, /Zkuste přihlášení přes Google znovu\./)
  })

  it('takes a session whose person is gone for nobody’s', async () => {
    let browser = testApp.browser()
    await browser.signIn(EVA)
    let connection = new DatabaseSync(testApp.databaseFile)
    try {
      connection.prepare('DELETE FROM people WHERE email = ?').run(EVA.email)
    } finally {
      connection.close()
    }

    assert.equal((await browser.get(routes.home.href())).status, 303)
  })

  it('says nothing when a session ended before its time, and signs in silently', async () => {
    let browser = testApp.browser()
    await browser.signIn(EVA)
    // The session is gone, and the marker of when it would end is still ahead.
    browser.forgetCookie('schuzky_session')

    let response = await browser.get(routes.home.href())

    assert.equal(response.headers.get('Location'), silentAddress('/'))
    assert.equal(browser.cookie('schuzky_signed_in_until'), undefined)
  })

  it('sends a form refused for an expired sign-in back to the page it was on', async () => {
    let browser = testApp.browser()
    await browser.signIn(MARIE)
    let token = await browser.csrfToken(routes.settings.index.href())
    browser.forgetCookie('schuzky_session')
    let past = Temporal.Now.instant().subtract({ hours: 1 })
    browser.keepCookie(await createSignedInUntilCookie(ENVIRONMENT).serialize(stamp(past)))

    let response = await browser.post(
      routes.settings.addAccess.href(),
      { _csrf: token, email: EVA.email, kind: 'account' },
      undefined,
      { Referer: `${ORIGIN}${routes.settings.index.href()}` },
    )

    assert.equal(
      response.headers.get('Location'),
      signInAddress({ redirectTo: '/settings', error: 'expired' }),
    )

    /* From a refused add form, drawn at its action, it is Settings again: the action has no page.
       The expiry was told once already, so this time nothing is said. */
    let again = await browser.post(
      routes.settings.addAccess.href(),
      { _csrf: token, email: EVA.email, kind: 'account' },
      undefined,
      { Referer: `${ORIGIN}${routes.settings.addAccess.href()}` },
    )
    assert.equal(again.headers.get('Location'), silentAddress('/settings'))
  })

  it('tells an expired sign-in in an info Callout and keeps where it was headed', async () => {
    let browser = testApp.browser()
    await browser.signIn(EVA)
    browser.forgetCookie('schuzky_session')
    let past = Temporal.Now.instant().subtract({ hours: 1 })
    browser.keepCookie(await createSignedInUntilCookie(ENVIRONMENT).serialize(stamp(past)))

    let response = await browser.get(routes.settings.index.href())
    let location = signInAddress({ redirectTo: '/settings', error: 'expired' })

    assert.equal(response.headers.get('Location'), location)
    let html = await (await browser.get(location)).text()
    assert.match(html, /Přihlášení vypršelo\./)
    assert.match(html, /data-tone="info"/)
  })

  it('signs out with a POST onto the signed-out card, rotating the id', async () => {
    let browser = testApp.browser()
    await browser.signIn(EVA)
    let signedIn = browser.cookie('schuzky_session')
    let token = await browser.csrfToken(routes.home.href())

    let response = await browser.post(routes.signOut.href(), { _csrf: token })

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), `${routes.signIn.href()}?signed-out=1`)
    assert.notEqual(browser.cookie('schuzky_session'), signedIn)
    let html = await (await browser.get(`${routes.signIn.href()}?signed-out=1`)).text()
    assert.match(html, /Jste odhlášeni/)
    assert.equal((await browser.get(routes.home.href())).status, 303)
  })

  it('refuses a sign-out from another site', async () => {
    let browser = testApp.browser()
    await browser.signIn(EVA)
    let token = await browser.csrfToken(routes.home.href())

    let response = await browser.post(
      routes.signOut.href(),
      { _csrf: token },
      'https://external.test',
    )

    assert.equal(response.status, 403)
  })

  it('refuses a form without the session’s token', async () => {
    let browser = testApp.browser()
    await browser.signIn(EVA)

    let response = await browser.post(routes.signOut.href(), { _csrf: 'forged' })

    assert.equal(response.status, 403)
  })
})
