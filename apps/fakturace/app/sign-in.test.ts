import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { describe, it, type TestContext } from 'remix/test'

import { FAKE_ACCOUNTS, FAKE_GROUP } from './fake-people.ts'
import { routes } from './routes.ts'
import { startTestApp } from './test-app.server.ts'

/*
 * Who gets in (`docs/security.md` § Who gets in), through the whole app: the fake Google says who
 * somebody is and the fake membership service whether they are in the group. What a member and an administrator may open is
 * `access.test.ts`.
 */

const HOME = routes.invoices.index.href()

type TestApp = Awaited<ReturnType<typeof startTestApp>>

async function withApp(run: (app: TestApp) => Promise<void>): Promise<void> {
  let app = await startTestApp()
  try {
    await run(app)
  } finally {
    await app.close()
  }
}

/** The path and the reason of the sign-in page an answer sends to. */
function refusal(response: Response): { error: string | null; path: string } {
  assert.equal(response.status, 303)
  let location = new URL(response.headers.get('Location') ?? '', 'http://localhost')
  return { error: location.searchParams.get('error'), path: location.pathname }
}

/** The sentence of the sign-in page that `response` sends to. */
async function pageAfter(
  browser: ReturnType<TestApp['browser']>,
  response: Response,
): Promise<string> {
  let page = await browser.get(response.headers.get('Location') ?? '')
  assert.equal(page.status, 200)
  return (await page.text()).replaceAll('\u00a0', ' ')
}

describe('signing in', () => {
  it('lets a member of the group in and brings them back where they were headed', async () => {
    await withApp(async (app) => {
      let browser = app.browser()
      let customers = routes.customers.index.href()

      let signedIn = await browser.signIn(FAKE_ACCOUNTS.editor, customers)

      assert.equal(signedIn.status, 303)
      assert.equal(signedIn.headers.get('Location'), customers)
      let page = await browser.get(customers)
      assert.equal(page.status, 200)
      assert.match(await page.text(), /Marie Horáková/)
    })
  })

  it('refuses an account on the domain that is not in the group, and names it', async () => {
    await withApp(async (app) => {
      let browser = app.browser()

      let refused = await browser.signIn(FAKE_ACCOUNTS.outsider)

      assert.deepEqual(refusal(refused), { error: 'notlisted', path: routes.auth.signIn.href() })
      assert.match(await pageAfter(browser, refused), /eva\.mala@vednemesicnik\.test/)
      assert.equal((await browser.get(HOME)).status, 303)
    })
  })

  it('refuses an account from another domain without asking about the group', async () => {
    await withApp(async (app) => {
      app.membership.setMembers(FAKE_GROUP, [FAKE_ACCOUNTS.personal.email])

      let refused = await app.browser().signIn(FAKE_ACCOUNTS.personal)

      assert.equal(refusal(refused).error, 'domain')
    })
  })

  it('refuses a member while the group cannot be checked', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await withApp(async (app) => {
      for (let mode of ['unavailable', 'unknown-group'] as const) {
        app.membership.setMode(mode)
        let browser = app.browser()

        let refused = await browser.signIn(FAKE_ACCOUNTS.colleague)

        assert.equal(refusal(refused).error, 'unavailable', mode)
        assert.equal((await browser.get(HOME)).status, 303, mode)
      }
    })
  })

  it('writes no row about somebody it refused', async () => {
    await withApp(async (app) => {
      await app.browser().signIn(FAKE_ACCOUNTS.outsider)

      let { rows = [] } = await app
        .database()
        .exec(sql`SELECT email FROM people WHERE email = ${FAKE_ACCOUNTS.outsider.email}`)
      assert.deepEqual(rows, [])
    })
  })
})

/* A restart forgets the kept answers, as ten minutes would. */
describe('somebody already signed in', () => {
  async function signedIn(app: TestApp) {
    let browser = app.browser()
    await browser.signIn(FAKE_ACCOUNTS.colleague)
    assert.equal((await browser.get(HOME)).status, 200)
    return browser
  }

  it('is let out once the group no longer names them, and their session ends', async () => {
    await withApp(async (app) => {
      let browser = await signedIn(app)
      app.membership.setMembers(FAKE_GROUP, [])
      await app.restart()

      let refused = await browser.get(HOME)
      assert.deepEqual(refusal(refused), { error: 'notlisted', path: routes.auth.signIn.href() })
      assert.match(await pageAfter(browser, refused), /jana\.novakova@vednemesicnik\.test/)

      app.membership.setMembers(FAKE_GROUP, [FAKE_ACCOUNTS.colleague.email])
      await app.restart()
      assert.equal((await browser.get(HOME)).status, 303)
    })
  })

  it('sees nothing while the group cannot be checked, and is still signed in after', async () => {
    await withApp(async (app) => {
      let browser = await signedIn(app)
      app.membership.setMode('unavailable')
      await app.restart()

      assert.equal(refusal(await browser.get(HOME)).error, 'unavailable')

      app.membership.setMode('answers')
      await app.restart()
      assert.equal((await browser.get(HOME)).status, 200)
    })
  })

  it('cannot write while the group cannot be checked', async () => {
    await withApp(async (app) => {
      let browser = await signedIn(app)
      let token = await browser.csrfToken(routes.signature.index.href())
      app.membership.setMode('unavailable')
      await app.restart()

      let refused = await browser.post(routes.signature.preference.href(), {
        _csrf: token,
        preference: 'issuer-label',
        value: 'Vystavila',
      })

      assert.equal(refusal(refused).error, 'unavailable')
      let { rows = [] } = await app
        .database()
        .exec(sql`SELECT issuer_label FROM people WHERE issuer_label = 'Vystavila'`)
      assert.deepEqual(rows, [])
    })
  })

  it('goes through Google silently again when only the session is gone', async () => {
    await withApp(async (app) => {
      let browser = await signedIn(app)
      app.google.answerSilentlyAs('account')
      browser.forgetCookie('fakturace_session')
      browser.forgetCookie('fakturace_signed_in_until')

      let { path, response } = await browser.follow(HOME)

      assert.equal(response.status, 200)
      assert.equal(path, HOME)
    })
  })
})

describe('signing out', () => {
  it('ends the session and says when, once', async () => {
    await withApp(async (app) => {
      let browser = app.browser()
      await browser.signIn(FAKE_ACCOUNTS.editor)
      let token = await browser.csrfToken(routes.auth.askSignOut.href())

      let left = await browser.post(routes.auth.signOut.href(), { _csrf: token })
      assert.equal(left.headers.get('Location'), `${routes.auth.signIn.href()}?signed-out=1`)

      assert.match(await pageAfter(browser, left), /Odhlášeno ve? \d{1,2}:\d{2}/)
      assert.doesNotMatch(await pageAfter(browser, left), /Odhlášeno ve? \d/)
      assert.equal((await browser.get(HOME)).status, 303)
    })
  })
})

describe('the way back after a sign-in', () => {
  it('never leads out of the app', async (testContext: TestContext) => {
    testContext.mock.method(console, 'error', () => {})
    await withApp(async (app) => {
      let signedIn = await app
        .browser()
        .signIn(FAKE_ACCOUNTS.editor, 'https://phishing.external.test/')

      assert.equal(signedIn.headers.get('Location'), routes.home.href())
    })
  })
})
