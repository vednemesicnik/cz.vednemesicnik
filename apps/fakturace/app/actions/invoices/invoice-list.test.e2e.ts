import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Page } from 'playwright'
import { createTestServer } from 'remix/node-fetch-server/test'
import { beforeAll, describe, it, type TestContext } from 'remix/test'

import { now, today } from '../../domain/dates.ts'
import { invoiceState } from '../../domain/invoice.ts'
import { startApp, type AppHarness } from '../../e2e-harness.server.ts'
import { routes } from '../../routes.ts'
import { invoiceActions } from '../../ui/invoice-actions.ts'

/**
 * A note written in the table, which is the surface the panel exists for.
 *
 * `router.fetch` sees the same `204` from either screen; what differs is what the browser does
 * next, and the promise is that it does not take anybody anywhere. Until 13 Aug 2026 the row's
 * item was a link to the doklad — an item that promises an edit and delivers a page — and the
 * whole of this screen's half of the note is that it never does that again.
 *
 * The table has no region of its own to ask for, so what repaints is the page it is standing
 * on: same address, same document, the mark on the number where there was none.
 */

/** Put on `window` before the act. Its survival says the document was never swapped. */
const MARKER = 'the same document'

const CANCEL = 'Stornovat…'

let app: AppHarness
/** An invoice whose row offers the note — issued, so it has a number cell to mark. */
let notableInvoiceId: string
/** A settled one, so the status filter can be made to hide it without changing anything. */
let paidInvoiceId: string
/** One whose row offers the cancellation dialog — the act the card check opens. */
let cancellableInvoiceId: string

beforeAll(async () => {
  app = await startApp()

  for (let summary of await app.repository.listInvoices(now().year)) {
    let invoice = await app.repository.getInvoice(summary.id)
    if (invoice === null || invoice.number === null) continue
    if (invoiceState(invoice, today()) === 'cancelled') continue

    notableInvoiceId ??= invoice.id
    if (invoiceState(invoice, today()) === 'paid') paidInvoiceId ??= invoice.id

    /* Asked of the thing that draws the menu rather than of a list of states written here,
       which would be a second answer to the same question and would drift from the first. */
    let offersCancelling = invoiceActions(invoice, today())
      .menu.flat()
      .some((action) => action.label === CANCEL)
    if (offersCancelling) cancellableInvoiceId ??= invoice.id
  }

  if (notableInvoiceId === undefined) throw new Error('the fixtures carry no invoice with a menu')
  if (paidInvoiceId === undefined) throw new Error('the fixtures carry no settled invoice')
  if (cancellableInvoiceId === undefined)
    throw new Error('the fixtures carry no cancellable invoice')
})

async function openApp(testContext: TestContext): Promise<Page> {
  let server = await createTestServer(app.handler)
  let page = await testContext.serve(server)
  await page.context().addCookies([{ ...app.signInCookie, url: server.baseUrl }])
  return page
}

describe('an internal note written in the invoice table', () => {
  it('marks the row without taking anybody to the doklad', async (testContext) => {
    let page = await openApp(testContext)
    let list = routes.invoices.index.href()
    let row = `tr:has(a[href="${routes.invoices.detail.href({ id: notableInvoiceId })}"])`
    await app.repository.setInternalNote(notableInvoiceId, '', 'Marek Vzorový')

    await page.goto(list)
    await page.evaluate((marker) => Object.assign(window, { __e2eDocument: marker }), MARKER)

    let mark = page.locator(`${row} [aria-label="má interní poznámku"]`)
    assert.equal(await mark.count(), 0, 'the row was already marked')

    /* `<summary>` rather than a role: the row's menu is a `<details>`, and its trigger is not
       a button to the accessibility tree. */
    /* Everything scoped to the row: the table draws a panel per row, so an unscoped field
       matches every one of them. */
    let cell = page.locator(row)
    await cell.locator('summary').click()
    await cell.getByRole('button', { name: 'Přidat interní poznámku' }).click()
    await cell.locator('textarea[name="internalNote"]').fill('Volat Vzorové, platí až po komisi')
    await cell.getByRole('button', { name: 'Hotovo' }).click()

    await mark.waitFor()
    assert.equal(new URL(page.url()).pathname, list, 'the save carried the reader off the table')
    assert.equal(
      await page.evaluate(() => Reflect.get(window, '__e2eDocument') ?? null),
      MARKER,
      'the table was thrown away for one sentence',
    )
    assert.equal(
      (await app.repository.getInvoice(notableInvoiceId))?.internalNote,
      'Volat Vzorové, platí až po komisi',
    )
  })
})

/**
 * The card `3g` (20 Seznam faktur - akce v seznamu) puts over this screen, and the two things only a browser can
 * say about it.
 *
 * Since 2 Sep 2026 the address is no longer part of it — `10a`: *„karta nepřidává nic, protože
 * není adresa"* — so the claim turned around: what must be true is that the list's own address
 * is exactly where it was, and that the table underneath has stopped being reachable. The
 * second half is `showModal()`'s doing rather than the shell's, and no response carries it.
 */
describe('a confirmation opened from a row in the invoice table', () => {
  it('stands over the table, which nobody can tab back into', async (testContext) => {
    let page = await openApp(testContext)
    let list = `${routes.invoices.index.href()}?year=${now().year}`
    let row = `tr:has(a[href="${routes.invoices.detail.href({ id: cancellableInvoiceId })}"])`

    await page.goto(list)
    await page.locator(row).locator('summary').click()
    await page.locator(row).getByRole('link', { name: CANCEL }).click()
    await page.locator('dialog[open]').waitFor()

    assert.equal(page.url().endsWith(list), true, 'the question went into the address')

    /* The table is behind a modal, so nothing in it may take focus — which is what `inert`
       used to be asked for by hand and what the platform now guarantees. */
    let reached = await page.evaluate(() => {
      let link = document.querySelector<HTMLAnchorElement>('table a[href]')
      link?.focus()
      return document.activeElement === link
    })
    assert.equal(reached, false, 'the table under the card stayed reachable')
  })

  /* The row menu folds as the card opens — *„panel nikdy nestojí nad svým vlastním menu, dvě
     vrstvy téhož ovládání vypadají jako chyba vykreslení"*. */
  it('folds the menu the act was chosen in', async (testContext) => {
    let page = await openApp(testContext)
    let row = `tr:has(a[href="${routes.invoices.detail.href({ id: cancellableInvoiceId })}"])`

    await page.goto(routes.invoices.index.href())
    await page.locator(row).locator('summary').click()
    assert.equal(await page.locator(`${row} details[open]`).count(), 1)

    await page.locator(row).getByRole('link', { name: CANCEL }).click()
    await page.locator('dialog[open]').waitFor()

    assert.equal(
      await page.locator(`${row} details[open]`).count(),
      0,
      'the menu stayed open under the card',
    )
  })
})
