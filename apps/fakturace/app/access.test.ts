import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { ROLE_LOST_MESSAGE } from '@vednemesicnik/server-kit/settings-change.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { Route } from 'remix/routes'
import { describe, it } from 'remix/test'

import { createInvoiceRepository } from './data/invoice-repository.server.ts'
import { today } from './domain/dates.ts'
import { FAKE_ACCOUNTS, FAKE_GROUP } from './fake-people.ts'
import { routes } from './routes.ts'
import { startTestApp } from './test-app.server.ts'
import { mainOf } from './test-html.ts'

/*
 * What each of the app's addresses answers to a member, to an administrator who is in no group, to
 * one nobody could verify, and to nobody (`docs/security.md` § Who gets in). The addresses are read
 * from the route map, so a new one without a guard fails here.
 */

type TestApp = Awaited<ReturnType<typeof startTestApp>>
type Browser = ReturnType<TestApp['browser']>

const PAGE = { Accept: 'text/html' }

/** The addresses with no guard of a right; what `/` does has tests of its own below. */
const OPEN = [routes.assets, routes.home, ...routesIn(routes.auth)]
const SETTINGS = routesIn(routes.settings)
const MEMBERS = routesIn(routes).filter(
  (entry) => !OPEN.includes(entry) && !SETTINGS.includes(entry),
)

function routesIn(map: object): Route[] {
  return Object.values(map).flatMap((entry) => (entry instanceof Route ? [entry] : routesIn(entry)))
}

/** The address of a route, with an ID no row has in place of every parameter. */
function hrefOf(entry: Route): string {
  return String(entry.pattern).replaceAll(/:\w+/g, 'nic')
}

async function withApp(
  run: (app: TestApp) => Promise<void>,
  options?: Parameters<typeof startTestApp>[0],
): Promise<void> {
  let app = await startTestApp(options)
  try {
    await run(app)
  } finally {
    await app.close()
  }
}

async function signedInAs(
  app: TestApp,
  account: (typeof FAKE_ACCOUNTS)[keyof typeof FAKE_ACCOUNTS],
) {
  let browser = app.browser()
  let signedIn = await browser.signIn(account)
  assert.equal(signedIn.headers.get('Location'), routes.home.href())
  return browser
}

/** Asks for the address as its page or its form does, with the session's token. */
function ask(browser: Browser, entry: Route, token: string): Promise<Response> {
  return entry.method === 'GET'
    ? browser.get(hrefOf(entry), PAGE)
    : browser.post(hrefOf(entry), { _csrf: token }, undefined, PAGE)
}

describe('every address of the app', () => {
  it('sends somebody who is not signed in to sign in', async () => {
    await withApp(async (app) => {
      let browser = await signedInAs(app, FAKE_ACCOUNTS.colleague)
      let token = await browser.csrfToken(routes.signature.index.href())
      assert.notEqual(token, '')
      /* Out of the groups, the person is nobody and the session with its token stays. */
      app.membership.setMembers(FAKE_GROUP, [])
      await app.restart()
      for (let entry of [...SETTINGS, ...MEMBERS]) {
        let answer = await ask(browser, entry, token)
        assert.equal(answer.status, 303, `${entry.method} ${hrefOf(entry)}`)
        assert.match(answer.headers.get('Location') ?? '', /^\/sign-in/, hrefOf(entry))
      }
    })
  })

  it('has no Settings for a member who does not administer', async () => {
    await withApp(async (app) => {
      let browser = await signedInAs(app, FAKE_ACCOUNTS.colleague)
      let token = await browser.csrfToken(routes.signature.index.href())
      for (let entry of SETTINGS) {
        let name = `${entry.method} ${hrefOf(entry)}`
        let answer = await ask(browser, entry, token)
        if (entry.method === 'GET') {
          assert.equal(answer.status, 404, name)
          let page = await textOf(answer)
          assert.match(page, /Stránka nenalezena · Fakturace/, name)
          assert.match(page, /Na seznam faktur/, name)
        } else {
          assert.equal(answer.status, 303, name)
          assert.equal(answer.headers.get('Location'), routes.invoices.index.href(), name)
          assert.ok(
            (await textOf(browser.get(routes.invoices.index.href()))).includes(ROLE_LOST_MESSAGE),
          )
        }
      }
    })
  })

  it('keeps invoices, customers and signatures from an administrator outside the groups', async () => {
    await withApp(async (app) => {
      let browser = await signedInAs(app, FAKE_ACCOUNTS.administrator)
      let token = await browser.csrfToken(routes.settings.index.href())
      for (let entry of MEMBERS) {
        let answer = await ask(browser, entry, token)
        assert.equal(answer.status, 403, `${entry.method} ${hrefOf(entry)}`)
        let page = await textOf(answer)
        assert.match(page, /Sem mají přístup jen členové vybraných skupin/)
        assert.match(page, /Přejít do Nastavení/)
      }
    })
  })

  it('says it does not know while the groups cannot be checked', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await withApp(async (app) => {
      app.membership.setMode('unavailable')
      let browser = await signedInAs(app, FAKE_ACCOUNTS.editor)
      let token = await browser.csrfToken(routes.settings.index.href())
      for (let entry of MEMBERS) {
        let answer = await ask(browser, entry, token)
        assert.equal(answer.status, 503, `${entry.method} ${hrefOf(entry)}`)
      }

      let customers = await textOf(browser.get(routes.customers.index.href(), PAGE))
      assert.match(customers, /Faktury a odběratele teď nejde ukázat/)
      assert.match(customers, /<a[^>]*href="\/customers"[^>]*>Zkusit znovu/)
      let signature = await textOf(browser.get(routes.signature.index.href(), PAGE))
      assert.match(signature, /Podpis teď nejde ukázat/)
    })
  })

  it('answers the same for an invoice that is there and one that is not', async () => {
    await withApp(async (app) => {
      let browser = await signedInAs(app, FAKE_ACCOUNTS.administrator)
      let [invoice] = await createInvoiceRepository(app.database()).listInvoices(today().year)
      assert.ok(invoice)

      let there = await browser.get(routes.invoices.detail.href({ id: invoice.id }), PAGE)
      let missing = await browser.get(routes.invoices.detail.href({ id: 'nic' }), PAGE)

      assert.equal(there.status, missing.status)
      /* The page knows its own address, which whoever asks knows too, and an island is named anew
         on every page. */
      let refusalOf = async (answer: Response) =>
        mainOf(await textOf(answer))
          .replaceAll(invoice.id, 'nic')
          .replaceAll(/rmx:h:\w+/g, '')
      assert.equal(await refusalOf(there), await refusalOf(missing))
    })
  })

  it('gives a script and an image no page', async () => {
    await withApp(async (app) => {
      let browser = await signedInAs(app, FAKE_ACCOUNTS.administrator)
      let answer = await browser.get(routes.registry.lookup.href(), { Accept: 'application/json' })
      assert.equal(answer.status, 403)
      assert.equal(await answer.text(), 'Forbidden')
    })
  })
})

describe('the start of the app', () => {
  it('leads a member to the invoices and an administrator outside the groups to Settings', async () => {
    await withApp(async (app) => {
      let member = await signedInAs(app, FAKE_ACCOUNTS.colleague)
      let administrator = await signedInAs(app, FAKE_ACCOUNTS.administrator)

      let locationOf = async (browser: Browser) =>
        (await browser.get(routes.home.href())).headers.get('Location')
      assert.equal(await locationOf(member), routes.invoices.index.href())
      assert.equal(await locationOf(administrator), routes.settings.index.href())
    })
  })

  it('brings an administrator outside the groups from a sign-in started there to Settings', async () => {
    await withApp(async (app) => {
      let browser = app.browser()
      let asked = await browser.follow(routes.home.href())
      let redirectTo = new URL(asked.path, 'http://app.test').searchParams.get('redirectTo')
      assert.equal(redirectTo, routes.home.href())

      let signedIn = await browser.signIn(FAKE_ACCOUNTS.administrator, redirectTo)
      let { path, response } = await browser.follow(signedIn.headers.get('Location') ?? '')

      assert.equal(path, routes.settings.index.href())
      assert.equal(response.status, 200)
    })
  })

  it('keeps in the panel what the person may open', async () => {
    await withApp(async (app) => {
      let linksOf = async (account: typeof FAKE_ACCOUNTS.editor, path: string) => {
        let page = await textOf((await signedInAs(app, account)).get(path, PAGE))
        let panel = /<aside[\s\S]*?<\/aside>/.exec(page)?.[0] ?? ''
        return [...panel.matchAll(/<a[^>]*href="([^"]+)"/g)].map(([, href]) => href)
      }
      let { customers, invoices, settings, signature } = routes
      let work = [invoices.index.href(), customers.index.href()]

      assert.deepEqual(await linksOf(FAKE_ACCOUNTS.editor, settings.index.href()), [
        ...work,
        settings.index.href(),
        signature.index.href(),
      ])
      assert.deepEqual(await linksOf(FAKE_ACCOUNTS.colleague, invoices.index.href()), [
        ...work,
        signature.index.href(),
      ])
      assert.deepEqual(await linksOf(FAKE_ACCOUNTS.administrator, settings.index.href()), [
        settings.index.href(),
      ])
    })
  })

  it('sends an administrator outside the groups from an error page to Settings', async () => {
    await withApp(async (app) => {
      let browser = await signedInAs(app, FAKE_ACCOUNTS.administrator)
      let page = await browser.get('/nothing-here', PAGE)
      assert.equal(page.status, 404)
      assert.match(await textOf(page), /href="\/settings"[^>]*>Do Nastavení/)
    })
  })
})

describe('a new deployment', () => {
  it('goes from its first administrator to a member at work', async () => {
    await withApp(
      async (app) => {
        app.membership.setMembers(FAKE_GROUP, [FAKE_ACCOUNTS.colleague.email])
        let administrator = await signedInAs(app, FAKE_ACCOUNTS.editor)
        let refused = await app.browser().signIn(FAKE_ACCOUNTS.colleague)
        assert.match(refused.headers.get('Location') ?? '', /error=notlisted/)

        let settings = routes.settings.index.href()
        assert.match(await textOf(administrator.get(settings)), /Zatím žádná\. Dokud nějakou/)
        let _csrf = await administrator.csrfToken(settings)
        let added = await administrator.post(routes.settings.access.add.href(), {
          _csrf,
          email: FAKE_GROUP,
          kind: 'group',
        })
        assert.equal(added.headers.get('Location'), settings)

        let member = await signedInAs(app, FAKE_ACCOUNTS.colleague)
        assert.equal((await member.get(routes.invoices.index.href())).status, 200)
      },
      { isNew: true },
    )
  })

  it('lets nobody but its first administrator in, to Settings alone, by a wrong group', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await withApp(async (app) => {
      app.membership.setMode('unknown-group')

      let administrator = await signedInAs(app, FAKE_ACCOUNTS.editor)
      let refused = await app.browser().signIn(FAKE_ACCOUNTS.colleague)

      assert.match(refused.headers.get('Location') ?? '', /error=unavailable/)
      assert.equal((await administrator.get(routes.settings.index.href(), PAGE)).status, 200)
      assert.equal((await administrator.get(routes.invoices.index.href(), PAGE)).status, 503)
    })
  })
})

describe('an administrator taken off the list', () => {
  it('has no Settings from their next request', async () => {
    await withApp(async (app) => {
      let administrators = createAdministratorStore(app.database())
      let { administrator, colleague, editor } = FAKE_ACCOUNTS
      await administrators.add(editor.email, colleague.email, Temporal.Now.instant())
      let browser = await signedInAs(app, colleague)
      assert.equal((await browser.get(routes.settings.index.href())).status, 200)

      let outside = await signedInAs(app, administrator)
      for (let { email, id } of await administrators.list()) {
        if (email !== editor.email) await administrators.remove(editor.email, id)
      }

      assert.equal((await browser.get(routes.settings.index.href(), PAGE)).status, 404)
      let signedOut = await outside.get(routes.settings.index.href(), PAGE)
      assert.match(signedOut.headers.get('Location') ?? '', /error=notlisted/)
    })
  })
})
