import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { isSettled } from '../../domain/invoice.ts'
import { startTestPages, type TestPages } from '../../test-page.server.ts'
import { routes } from '../../routes.ts'
import { invoiceActions } from '../../ui/invoice-actions.ts'

/**
 * The invoices of a customer draw the row menu of the list, and its questions have to lead back to
 * the customer (`40 Odběratel` 1d): this screen reaches the invoices' controller through a different
 * address, so the act's way home could be right on the list and wrong here.
 */

const CANCEL = 'Stornovat…'

let app: TestPages
/** A customer holding an invoice whose row offers the cancellation. */
let customerId: string
let cancellableId: string | undefined

/**
 * Whether this row's menu carries the act and the act goes through, asked of the thing that
 * draws the menu.
 *
 * A state list written here would be a second answer to a question `invoiceActions` already
 * answers, and the two would drift the first time a state changed hands. A settled invoice is
 * the one exception it cannot say: its menu carries the act and its card refuses it (`9h`).
 */
function offersCancelling(invoice: Invoice): boolean {
  let actions = invoiceActions(invoice, today())
  return !isSettled(invoice) && actions.menu.flat().some((action) => action.label === CANCEL)
}

beforeAll(async () => {
  app = await startTestPages()

  for (let customer of await app.repository.listCustomers()) {
    for (let summary of await app.repository.listInvoicesForCustomer(customer.id)) {
      let invoice = await app.repository.getInvoice(summary.id)
      if (invoice === null || !offersCancelling(invoice)) continue

      customerId = customer.id
      cancellableId = invoice.id
      return
    }
  }

  throw new Error('the fixtures carry no customer with a cancellable invoice')
})

afterAll(() => app.close())

describe('a question opened from a row on the customer’s card', () => {
  it('comes back to the card once the act is decided', async (testContext) => {
    let page = await app.openPage(testContext)
    let card = routes.customers.detail.href({ id: customerId })
    let id = cancellableId ?? ''
    let row = `[role="row"]:has(a[href="${routes.invoices.detail.href({ id })}"])`

    await page.goto(card)
    /* A scroll closes the menu, and the click of a button below the window begins with one. */
    await page.locator(row).scrollIntoViewIfNeeded()
    await page.evaluate(() => new Promise((settled) => requestAnimationFrame(settled)))
    await page.locator(row).locator('summary').click()
    await page.locator(row).getByRole('link', { name: CANCEL }).click()
    let dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox').fill('Vystavená na jiného odběratele')
    await dialog.getByRole('button', { exact: true, name: 'Stornovat' }).click()

    await page.waitForFunction(
      (pathname) => window.location.pathname === pathname && window.navigation.transition === null,
      card,
    )
    assert.equal((await app.repository.getInvoice(id))?.status, 'cancelled')
  })
})
