import { type TestBrowser, textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'

import { createInvoiceRepository } from '../../data/invoice-repository.server.ts'
import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { addTestPerson } from '../../data/test-repository.server.ts'
import { FAKE_ACCOUNTS } from '../../fake-people.ts'
import { startTestApp } from '../../test-app.server.ts'

/** The whole app over its made-up customers, and a browser signed in to it. */
export type CustomersApp = {
  browser: TestBrowser
  close(): Promise<void>
  /** The page at `path` from its `<main>` on, which a dialog over it follows. */
  page(path: string): Promise<string>
  /** Sends a form as the page does. */
  post(path: string, fields?: Record<string, string>): Promise<Response>
  repository: InvoiceRepository
}

export async function startCustomersApp(): Promise<CustomersApp> {
  let app = await startTestApp()
  let browser = app.browser()
  await browser.signIn(FAKE_ACCOUNTS.editor)
  await addTestPerson(app.database())

  return {
    browser,
    close: () => app.close(),
    async page(path) {
      let html = await textOf(browser.get(path))
      return html.slice(html.indexOf('<main'))
    },
    async post(path, fields = {}) {
      let _csrf = await browser.csrfToken('/customers/new')
      return browser.post(path, { ...fields, _csrf })
    },
    repository: createInvoiceRepository(app.database()),
  }
}
