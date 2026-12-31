import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Page } from 'playwright'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { draft } from '../../data/test-data.server.ts'
import { today } from '../../domain/dates.ts'
import { hasConfirmedPayment } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { startTestPages, type TestPages } from '../../test-page.server.ts'
import { invoiceActions } from '../../ui/invoice-actions.ts'

/* What a question asked in a row does in a browser: it stands over the list, and every way out of
   it leads to the list as it was. */

const CANCEL = 'Stornovat…'

let app: TestPages
let cancellable: { id: string; number: string; year: number }
let list: string

beforeAll(async () => {
  app = await startTestPages()

  for (let summary of await app.invoices()) {
    let invoice = await app.repository.getInvoice(summary.id)
    if (invoice === null || invoice.number === null) continue
    /* One with a payment is refused in the dialog (`9h`), though its menu has the act. */
    if (hasConfirmedPayment(invoice)) continue
    let { menu } = invoiceActions(invoice, today(), 'list')
    if (menu.flat().every(({ label }) => label !== CANCEL)) continue
    cancellable = { id: invoice.id, number: invoice.number, year: invoice.issueDate.year }
    break
  }
  list = `${routes.invoices.index.href()}?year=${cancellable.year}&q=${cancellable.number}`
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
    /* The address follows the page, which is drawn first. */
    await page.waitForURL((url) => url.href.endsWith(list))
    assert.equal((await app.repository.getInvoice(cancellable.id))?.status, 'cancelled')
  })
})

describe('the year of the list', () => {
  it('is chosen from a menu, which closes on Esc and once it is answered', async (testContext) => {
    let earlier = today().year - 2
    let issueDate = today().with({ year: earlier })
    let author = await app.repository.recordSignIn(
      'eva@vednemesicnik.test',
      'Eva Vzorová',
      Temporal.Now.instant(),
    )
    await app.repository.createDraft(draft({ dueDate: issueDate, issueDate }), author)
    let page = await app.openPage(testContext)
    let menu = page.locator('[data-filter-menu]')

    await page.goto(`${routes.invoices.index.href()}?year=${today().year}`)
    await menu.locator('summary').click()
    let choice = menu.getByRole('link', { name: String(earlier) })
    await choice.waitFor()
    await page.keyboard.press('Escape')
    await choice.waitFor({ state: 'hidden' })

    await menu.locator('summary').click()
    await choice.click()
    await page.waitForURL((url) => url.searchParams.get('year') === String(earlier))
    await choice.waitFor({ state: 'hidden' })
    assert.match((await menu.locator('summary').textContent()) ?? '', new RegExp(`${earlier}$`))
    assert.equal(
      await menu.locator('summary').evaluate((summary) => summary === document.activeElement),
      true,
      'the focus went with the menu',
    )
  })
})

describe('picking invoices', () => {
  /* The filters take two rows beside the panel on a portrait tablet, and one on a computer. */
  for (let width of [768, 834, 870, 900, 960, 1000, 1024, 1336]) {
    it(`leaves the list where it is at ${width} px`, async (testContext) => {
      let page = await app.openPage(testContext)
      await page.setViewportSize({ height: 900, width })
      await page.goto(`${routes.invoices.index.href()}?year=${cancellable.year}`)
      let boxes = page.locator('input[type="checkbox"]:visible')
      let before = await boxes.first().boundingBox()

      await boxes.first().check()

      await page.getByRole('button', { name: /^Zapsat.platbu…$/ }).waitFor()
      assert.equal((await boxes.first().boundingBox())?.y, before?.y)
    })
  }
})

describe('the search', () => {
  it('is cleared by its cross where the browser cannot search while typing', async (testContext) => {
    let page = await app.openPage(testContext)
    await page.addInitScript(() => {
      Reflect.deleteProperty(NavigateEvent.prototype, 'sourceElement')
    })
    await page.goto(`${routes.invoices.index.href()}?year=${cancellable.year}&q=nenajde`)

    await page.getByRole('button', { name: /^Zrušit.hledání$/ }).click()

    await page.waitForURL((url) => !url.searchParams.has('q'))
    assert.equal(await page.getByRole('searchbox').inputValue(), '')
  })
})

describe('issuing with the PDF from the list', () => {
  it('saves the file and leaves the browser at the list', async (testContext) => {
    let page = await app.openPage(testContext)
    let invoices = await app.invoices()
    let unissued = invoices.find((invoice) => invoice.status === 'draft')
    if (unissued === undefined) throw new Error('the fixtures carry no draft to be issued')

    await page.goto(`${routes.invoices.askIssue.href({ id: unissued.id })}?from=list`)
    let question = page.getByRole('dialog')
    await question.getByText(/Stáhnout.PDF/).click()
    let download = page.waitForEvent('download')
    await question.getByRole('button', { name: 'Vystavit' }).click()

    assert.equal(await (await download).failure(), null)
    await page.waitForURL((url) => url.pathname === routes.invoices.index.href())
  })
})
