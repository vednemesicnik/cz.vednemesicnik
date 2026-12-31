import type { Page } from 'playwright'
import { createTestServer } from 'remix/node-fetch-server/test'
import type { TestContext } from 'remix/test'
import { createTestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'

import type { InvoiceRepository } from './data/invoice-repository.ts'
import type { Invoice } from './domain/invoice.ts'
import { createFakeApp, type FakeApp } from './fake-app.server.ts'
import { FAKE_ACCOUNTS } from './fake-people.ts'
import { routes } from './routes.ts'

/*
 * The fake app in a real browser. The server's suite reads a `Response`, which cannot see the
 * browser's half of a request: hydration, an intercepted navigation, a form that submits without
 * its body.
 */

/** Every cookie a sign-in leaves, which is how a page gets past Google. */
const SIGN_IN_COOKIES = ['fakturace_session', 'fakturace_signed_in_until']

export type TestPages = {
  /** Stops the server and the app; after the file's last test. */
  close(): Promise<void>
  /** Every invoice, of any year: the fixtures count their days back from today. */
  invoices(): Promise<Invoice[]>
  /** A browser page on the app with an editor signed in, closed after the test. */
  openPage(testContext: TestContext): Promise<Page>
  /** The app's own invoices, for the ids a flow acts on and for what it wrote. */
  repository: InvoiceRepository
}

/**
 * Starts one app for a test file, served for real. The server listens first, because the app
 * refuses a form whose `Origin` is not the address it was started with.
 */
export async function startTestPages(): Promise<TestPages> {
  let fakeApp: FakeApp | undefined
  let server = await createTestServer((request) => fakeApp!.fetch(request))
  let app = await createFakeApp({ APP_ORIGIN: server.baseUrl, NODE_ENV: 'test' })
  fakeApp = app

  let browser = createTestBrowser({
    fetch: app.fetch,
    origin: server.baseUrl,
    signIn: {
      google: app.google,
      page: routes.auth.signIn.href(),
      start: routes.auth.google.start.href(),
    },
  })
  await browser.signIn(FAKE_ACCOUNTS.editor)
  let cookies = SIGN_IN_COOKIES.map((name) => {
    let value = browser.cookie(name)
    if (value === undefined) throw new Error(`the sign-in set no ${name}`)
    return { name, url: server.baseUrl, value }
  })

  let { repository } = app
  return {
    async close() {
      await server.close()
      await app.close()
    },
    async invoices() {
      let years = await repository.listYears()
      return (await Promise.all(years.map((year) => repository.listInvoices(year)))).flat()
    },
    async openPage(testContext) {
      // The page closes with its test; the server stays for the file's next one.
      let page = await testContext.serve({ baseUrl: server.baseUrl, close: async () => {} })
      await page.context().addCookies(cookies)
      return page
    },
    repository,
  }
}
