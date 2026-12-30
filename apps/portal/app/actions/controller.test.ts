import { DatabaseSync } from 'node:sqlite'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import { createSignedInUntilCookie } from '../auth/session.server.ts'
import { stamp } from '../domain/time.ts'
import { routes } from '../routes.ts'
import {
  ENVIRONMENT,
  EVA,
  JANA,
  MARIE,
  PETR,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../test-app.server.ts'

let testApp: TestApp

async function addSpolek(): Promise<void> {
  let marie = testApp.browser()
  await marie.signIn(MARIE)
  let token = await marie.csrfToken(routes.settings.sections.add.href())
  let saved = await marie.post(routes.settings.sections.create.href(), {
    _csrf: token,
    group: 'vsichni@vednemesicnik.test',
    keepsContent: 'on',
    name: 'Spolek',
  })
  assert.equal(saved.status, 303)
}

describe('sign-in and the overview', () => {
  before(async () => {
    testApp = await startTestApp('overview')
    await addSpolek()
  })

  after(async () => {
    await testApp.close()
  })

  it('sends somebody not signed in to Google silently, keeping where they were going', async () => {
    let response = await testApp.browser().get(routes.settings.index.href())

    assert.equal(response.status, 303)
    assert.equal(
      response.headers.get('Location'),
      `${routes.google.start.href()}?${new URLSearchParams({ silent: '1', redirectTo: '/settings' })}`,
    )
  })

  it('signs in anybody on the domain and lands them on the overview', async () => {
    let browser = testApp.browser()
    let returned = await browser.signIn(JANA)

    assert.equal(returned.status, 303)
    assert.equal(returned.headers.get('Location'), routes.home.href())
    let page = await textOf(browser.get(routes.home.href()))
    assert.match(page, /Jana Nováková/)
    assert.match(page, /Spolek/)
    assert.doesNotMatch(page, /Nastavení/)
  })

  it('refuses an account off the domain with the apps’ shared sentence', async () => {
    let browser = testApp.browser()
    let returned = await browser.signIn(PETR)
    let page = await textOf(browser.get(returned.headers.get('Location') ?? ''))

    assert.match(page, /vednemesicnik\.test/)
    assert.equal((await browser.get(routes.home.href())).status, 303)
  })

  it('says a failed return from Google, with nobody signed in', async () => {
    let browser = testApp.browser()
    let returned = await browser.signIn(new Error('access_denied'))

    assert.equal(returned.headers.get('Location'), `${routes.signIn.href()}?error=oauth`)
    assert.match(
      await textOf(browser.get(`${routes.signIn.href()}?error=oauth`)),
      /Zkuste přihlášení přes Google znovu\./,
    )
    assert.equal((await browser.get(routes.home.href())).status, 303)
  })

  it('tells a sign-in that ran out, once, and keeps where it was headed', async () => {
    let browser = testApp.browser()
    await browser.signIn(JANA)
    browser.forgetCookie('portal_session')
    let past = Temporal.Now.instant().subtract({ hours: 1 })
    browser.keepCookie(await createSignedInUntilCookie(ENVIRONMENT).serialize(stamp(past)))

    let response = await browser.get(routes.settings.index.href())
    let location = `${routes.signIn.href()}?${new URLSearchParams({ redirectTo: '/settings', error: 'expired' })}`
    assert.equal(response.headers.get('Location'), location)
    assert.match(await textOf(browser.get(location)), /Přihlášení vypršelo\./)

    let again = await browser.get(routes.settings.index.href())
    assert.doesNotMatch(again.headers.get('Location') ?? '', /expired/)
  })

  it('tells somebody in no section’s group whom to write to (10b)', async () => {
    let browser = testApp.browser()
    await browser.signIn(EVA)
    let page = await textOf(browser.get(routes.home.href()))

    assert.match(page, /Nejste v žádné skupině/)
    assert.match(page, /href="mailto:admin@vednemesicnik\.test"/)
  })

  it('says the groups cannot be checked, and keeps the person signed in (10c)', async () => {
    let browser = testApp.browser()
    testApp.membership.setMode('unavailable')
    try {
      await browser.signIn(TOMAS)
      let response = await browser.get(`${routes.home.href()}?retry=1`)
      let page = await textOf(response)

      assert.equal(response.status, 200)
      assert.match(page, /Na přehledu mohou chybět sekce/)
      assert.match(page, /Zkusit znovu/)
    } finally {
      testApp.membership.setMode('answers')
    }
  })

  it('shows Settings in the panel to an administrator only', async () => {
    let marie = testApp.browser()
    await marie.signIn(MARIE)

    assert.match(await textOf(marie.get(routes.home.href())), /Nastavení/)
  })

  it('signs out by a form, and the session goes with it', async () => {
    let browser = testApp.browser()
    await browser.signIn(JANA)
    let token = await browser.csrfToken(routes.home.href())

    let out = await browser.post(routes.signOut.href(), { _csrf: token })
    assert.equal(out.status, 303)
    assert.equal((await browser.get(routes.home.href())).status, 303)
  })

  it('refuses a form from another site', async () => {
    let browser = testApp.browser()
    await browser.signIn(JANA)
    let token = await browser.csrfToken(routes.home.href())

    let response = await browser.post(
      routes.signOut.href(),
      { _csrf: token },
      'https://elsewhere.external.test',
    )
    assert.equal(response.status, 403)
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
})
