import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Page } from 'playwright'
import { createTestServer } from 'remix/node-fetch-server/test'
import { beforeAll, describe, it, type TestContext } from 'remix/test'

import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { isSettled } from '../../domain/invoice.ts'
import { startApp, type AppHarness } from '../../e2e-harness.server.ts'
import { routes } from '../../routes.ts'
import { invoiceActions } from '../../ui/invoice-actions.ts'

/**
 * The third screen drawing the row menu, and therefore the third holding its dialogs.
 *
 * `Seznam faktur - akce v seznamu 3g`, since 30 Aug 2026: *„Potvrzovací dialog stojí nad tou obrazovkou, ze
 * které akt vyšel"*, and `Odběratel 1d` draws that menu on this card with *Stornovat…* in it.
 * The rule is one rule — the reason it is proved again here rather than trusted is that this
 * screen reaches the invoices controller through a different address, so the act's way home
 * (`backFrom`) is the thing that could be right on the list and wrong here.
 *
 * `router.fetch` cannot see either half: the `303` names an address the server was handed,
 * and whether the card stands over this table is a property of the rendered page.
 */

const CANCEL = 'Stornovat…'

let app: AppHarness
/** A customer holding two invoices whose rows offer the cancellation dialog. */
let customerId: string
/** One per check: the second is decided, and a decided one stops offering the act. */
let cancellableIds: string[] = []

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
  app = await startApp()

  for (let customer of await app.repository.listCustomers()) {
    let mine: string[] = []

    for (let summary of await app.repository.listInvoicesForCustomer(customer.id)) {
      let invoice = await app.repository.getInvoice(summary.id)
      if (invoice === null) continue
      if (offersCancelling(invoice)) mine.push(invoice.id)
    }

    if (mine.length >= 2) {
      customerId = customer.id
      cancellableIds = mine
      break
    }
  }

  if (cancellableIds.length < 2) {
    throw new Error('the fixtures carry no customer with two cancellable invoices')
  }
})

async function openApp(testContext: TestContext): Promise<Page> {
  let server = await createTestServer(app.handler)
  let page = await testContext.serve(server)
  await page.context().addCookies([{ ...app.signInCookie, url: server.baseUrl }])
  return page
}

/**
 * The card over the customer's own screen, which is the third place the row menu is drawn.
 *
 * `3g` (20 Seznam faktur - akce v seznamu), since 30 Aug 2026: *„Potvrzovací dialog stojí nad tou obrazovkou, ze
 * které akt vyšel."* Since 2 Sep the card is no longer in the address at all, so what a browser
 * has to show is that nothing moved: the reader is still on the customer's card, with the same
 * address, when the act is done.
 */
describe('a confirmation opened from a row on the customer’s card', () => {
  it('stands over the card rather than carrying the reader to the doklad', async (testContext) => {
    let page = await openApp(testContext)
    let card = routes.customers.detail.href({ id: customerId })
    let id = cancellableIds[0] ?? ''
    let row = `tr:has(a[href="${routes.invoices.detail.href({ id })}"])`

    await page.goto(card)
    await page.locator(row).locator('summary').click()
    await page.locator(row).getByRole('link', { name: CANCEL }).click()
    await page.locator('dialog[open]').waitFor()

    assert.equal(
      new URL(page.url()).pathname,
      card,
      'the card left the customer’s screen instead of standing over it',
    )
    assert.equal(new URL(page.url()).search, '', 'the question went into the address')
  })

  it('comes back to the card once the act is decided', async (testContext) => {
    let page = await openApp(testContext)
    let card = routes.customers.detail.href({ id: customerId })
    let id = cancellableIds[1] ?? ''
    let row = `tr:has(a[href="${routes.invoices.detail.href({ id })}"])`

    await page.goto(card)
    await page.locator(row).locator('summary').click()
    await page.locator(row).getByRole('link', { name: CANCEL }).click()
    await page.locator('dialog[open]').waitFor()

    await page.getByRole('button', { name: 'Stornovat' }).click()
    await page.waitForFunction(() => document.querySelector('dialog[open]') === null)

    assert.equal(
      new URL(page.url()).pathname,
      card,
      'the decided act answered with the doklad instead of the card it came from',
    )
    assert.equal(
      (await app.repository.getInvoice(id))?.status,
      'cancelled',
      'the invoice was not cancelled',
    )
  })
})
