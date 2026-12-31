import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Page } from 'playwright'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { today } from '../../domain/dates.ts'
import { isSettled } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { startTestPages, type TestPages } from '../../test-page.server.ts'
import { invoiceActions } from '../../ui/invoice-actions.ts'

/* What a question asked in a row does in a browser: it stands over the list, and every way out of
   it leads to the list as it was. */

const CANCEL = 'Stornovat…'

let app: TestPages
let cancellable: { id: string; number: string }
let list: string

beforeAll(async () => {
  app = await startTestPages()

  for (let summary of await app.repository.listInvoices(today().year)) {
    let invoice = await app.repository.getInvoice(summary.id)
    if (invoice === null || invoice.number === null) continue
    /* A settled one is refused in the dialog (`9h`), though its menu has the act. */
    if (isSettled(invoice)) continue
    let { menu } = invoiceActions(invoice, today(), 'list')
    if (menu.flat().every(({ label }) => label !== CANCEL)) continue
    cancellable = { id: invoice.id, number: invoice.number }
    break
  }
  list = `${routes.invoices.index.href()}?year=${today().year}&q=${cancellable.number}`
})

afterAll(() => app.close())

async function askToCancel(page: Page): Promise<void> {
  await page.goto(list)
  await page.locator(`summary[aria-label="Další akce ${cancellable.number}"]:visible`).click()
  await page.getByRole('link', { name: CANCEL }).click()
  await page.getByRole('dialog').waitFor()
}

function questionPath(): string {
  return routes.invoices.askCancel.href({ id: cancellable.id })
}

describe('a question asked in a row of the list', () => {
  it('has an address, and both Zpět and the browser’s Back lead to the list', async (testContext) => {
    let page = await app.openPage(testContext)

    await askToCancel(page)
    assert.equal(new URL(page.url()).pathname, questionPath())
    await page.getByRole('dialog').getByRole('link', { name: 'Zpět' }).click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    assert.ok(page.url().endsWith(list), page.url())

    await askToCancel(page)
    await page.goBack()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    assert.ok(page.url().endsWith(list), page.url())
  })

  it('stays over the list when it is reloaded, and leads back there once answered', async (testContext) => {
    let page = await app.openPage(testContext)

    await askToCancel(page)
    await page.reload()
    let dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox').fill('Vystavená na jiného odběratele')
    await dialog.getByRole('button', { name: 'Stornovat' }).click()

    await dialog.waitFor({ state: 'detached' })
    assert.ok(page.url().endsWith(list), page.url())
    assert.equal((await app.repository.getInvoice(cancellable.id))?.status, 'cancelled')
  })
})

describe('issuing with the PDF from the list', () => {
  it('saves the file and leaves the browser at the list', async (testContext) => {
    let page = await app.openPage(testContext)
    let invoices = await app.repository.listInvoices(today().year)
    let draft = invoices.find((invoice) => invoice.status === 'draft')
    if (draft === undefined) throw new Error('the fixtures carry no draft to be issued')

    await page.goto(`${routes.invoices.askIssue.href({ id: draft.id })}?from=list`)
    let question = page.getByRole('dialog')
    await question.getByText(/Stáhnout.PDF/).click()
    let download = page.waitForEvent('download')
    await question.getByRole('button', { name: 'Vystavit' }).click()

    assert.equal(await (await download).failure(), null)
    await page.waitForURL((url) => url.pathname === routes.invoices.index.href())
  })
})
