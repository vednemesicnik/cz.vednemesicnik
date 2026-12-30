import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Page } from 'playwright'
import { afterAll, beforeAll, describe, it, type TestContext } from 'remix/test'

import { startTestPages, type TestPages } from '../../test-page.server.ts'
import { routes } from '../../routes.ts'

/**
 * The items table between nothing and its next line, as somebody typing meets it.
 *
 * The route tests prove the same shapes arrive from the server. What they cannot see is the
 * hydrated half: that the ghost row hands its letters to a line of their own and the caret goes
 * with them, and that the empty table gets the focus back when the last line leaves — both
 * without a round trip, which the marker on `window` is there to prove.
 */

const MARKER = 'the same document'

let app: TestPages

beforeAll(async () => {
  app = await startTestPages()
})

afterAll(() => app.close())

/**
 * `beforeLoad` runs against the page that is about to be navigated, for the one thing that has
 * to be in place before the document arrives rather than after: a faked clock, which only counts
 * for timers armed under it.
 */
async function openNewInvoice(
  testContext: TestContext,
  beforeLoad?: (page: Page) => Promise<void>,
): Promise<Page> {
  let page = await app.openPage(testContext)
  await beforeLoad?.(page)

  await page.goto(routes.invoices.new.href())
  // The islands' modules, so every click below lands on a hydrated handler.
  await page.waitForLoadState('networkidle')
  await page.evaluate((marker) => Object.assign(window, { __e2eDocument: marker }), MARKER)

  return page
}

async function sameDocument(page: Page): Promise<boolean> {
  return (await page.evaluate(() => Reflect.get(window, '__e2eDocument') ?? null)) === MARKER
}

async function focusedId(page: Page): Promise<string | null> {
  return await page.evaluate(() => document.activeElement?.id ?? null)
}

describe('the items table on a new invoice', () => {
  it('starts empty, and its first line takes the caret', async (testContext) => {
    let page = await openNewInvoice(testContext)

    assert.equal(await page.locator('input[name="item.description"]').count(), 0)
    assert.equal(await page.locator('input[name="item.new"]').count(), 0)

    await page.locator('button[value="add-item"]').click()
    await page.locator('input[name="item.new"]').waitFor()

    assert.equal(await page.locator('input[name="item.description"]').count(), 1)
    assert.equal(await focusedId(page), 'row-0-description')
    assert.ok(await sameDocument(page), 'the first line was a round trip')
  })

  it('turns what is typed into the ghost row into a line, and the typing goes on there', async (testContext) => {
    let page = await openNewInvoice(testContext)
    await page.locator('button[value="add-item"]').click()
    await page.locator('input[name="item.new"]').waitFor()

    await page.locator('input[name="item.new"]').pressSequentially('Ti')
    await page.keyboard.type('sk letáků')

    assert.equal(await focusedId(page), 'row-1-description')
    assert.equal(await page.locator('#row-1-description').inputValue(), 'Tisk letáků')
    assert.equal(await page.locator('input[name="item.new"]').count(), 1)
    assert.equal(await page.locator('input[name="item.new"]').inputValue(), '')
    assert.ok(await sameDocument(page), 'the ghost row went to the server')
  })

  it('gives the focus to + První položka when the last line goes', async (testContext) => {
    let page = await openNewInvoice(testContext)
    await page.locator('button[value="add-item"]').click()
    await page.locator('input[name="item.new"]').waitFor()

    await page.locator('button[value="remove-item:0"]').click()
    await page.locator('input[name="item.new"]').waitFor({ state: 'detached' })

    assert.equal(await page.locator('input[name="item.description"]').count(), 0)
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute('value') ?? null),
      'add-item',
      'the focus went down with the button that removed the line',
    )
    assert.ok(await sameDocument(page), 'removing the last line was a round trip')
  })
})

/*
 * *Načíst* is a round trip that keeps the document, so the islands on the form are drawn again
 * rather than mounted anew — and each of them has to show what the server just drew.
 */
describe('picking a customer on a new invoice', () => {
  async function pick(page: Page, name: string): Promise<void> {
    let customer = (await app.repository.listCustomers()).find((each) => each.name === name)
    assert.ok(customer, `the fixtures no longer contain ${name}`)

    await page.locator('#customerId').selectOption(customer.id)
    await page.locator('button[value="pick-customer"]').click()
    await page.waitForFunction(
      (expected) =>
        (document.querySelector('#field-customer-name') as HTMLInputElement).value === expected,
      name,
    )
  }

  it('brings the customer’s agreed term into the dates', async (testContext) => {
    let page = await openNewInvoice(testContext)

    await pick(page, 'Městská knihovna Příklad 3')

    assert.equal(await page.locator('#field-dueDays').inputValue(), '30')
    assert.ok(await sameDocument(page), 'picking a customer reloaded the page')
  })

  it('names the act by the customer’s delivery, and the panel submits that act', async (testContext) => {
    let page = await openNewInvoice(testContext)
    assert.equal(await page.locator('button[value="issue"]').textContent(), 'Vystavit a odeslat')

    await pick(page, 'Jana Vzorová')

    assert.equal(await page.locator('button[value="issue"]').textContent(), 'Vystavit a vytisknout')
    assert.equal(await page.locator('input[name="landing"]:checked').getAttribute('value'), 'print')
  })
})

/**
 * The form writing itself, and the head saying when it last did (`5e`).
 *
 * The route tests prove the intent writes. What only a browser can show is the half the
 * decision of 18 Sep 2026 rests on: that the first write comes with the first entered value and
 * not with the opening, that leaving the page takes the change still under the cursor with it,
 * and that the no-script submit is gone once there is a script.
 */
describe('the koncept saving itself', () => {
  /** The head's readout. `role="status"` is the app's own semantics, not a hook for a test. */
  function saved(page: Page) {
    return page.locator('[role="status"]').filter({ hasText: 'Uloženo' })
  }

  /** The trail's own way back, which the panel's link would otherwise be confused with. */
  function crumb(page: Page) {
    return page.getByLabel('Cesta ke stránce').getByRole('link', { name: 'Faktury vydané' })
  }

  async function konceptCount(): Promise<number> {
    let invoices = await app.repository.listInvoices(new Date().getFullYear())
    return invoices.filter((invoice) => invoice.number === null).length
  }

  it('takes the head’s save away once there is a script, and leaves it without one', async (testContext) => {
    let page = await openNewInvoice(testContext)

    assert.equal(
      await page.locator('button[value="save"]').count(),
      0,
      'the hydrated head still offers to do what the form now does by itself',
    )
    assert.equal(await page.locator('button[value="save-and-preview"]').textContent(), 'Náhled')

    let withoutScript = await page.request.get(routes.invoices.new.href())
    assert.ok(
      (await withoutScript.text()).includes('Uložit jako koncept'),
      'the document the no-script path gets carries no way to put a koncept down',
    )
  })

  it('gives the readout its date once the sitting has crossed midnight', async (testContext) => {
    /*
     * The one thing about `5e`'s fourth state that no unit test can reach: that the timer is
     * armed at all, and that what it wakes redraws the readout. The formatter's own decisions —
     * the day in front, the year left out, `9:05` unpadded — are settled in `saved-at.test.ts`.
     *
     * The clock is faked to **tonight**, not to a fixed date, because only the browser's clock
     * can be moved: `savedAt` is stamped by the server, which goes on living in real time. Set
     * to 23:55 today, the two agree on the day exactly as they do in an ordinary sitting, and
     * the twenty minutes forward are then the only thing the assertion is about.
     */
    let tonight = new Date()
    tonight.setHours(23, 55, 0, 0)
    let page = await openNewInvoice(testContext, (opening) =>
      opening.clock.install({ time: tonight }),
    )

    await page.locator('#field-customer-name').fill('Knihovna Příklad')
    await page.locator('#field-customer-name').blur()
    await saved(page).waitFor()

    assert.match(
      (await saved(page).textContent()) ?? '',
      /^Uloženo \d{1,2}:\d{2}$/,
      'the readout carried a date while the write was still from today',
    )

    await page.clock.fastForward('00:20:00')

    await assert.doesNotReject(
      saved(page)
        .filter({ hasText: /^Uloženo \d{1,2}\. \d{1,2}\. \d{1,2}:\d{2}$/ })
        .waitFor(),
      'midnight passed and the readout still claimed the write was today',
    )
  })

  it('writes nothing while the form is untouched, and the head says nothing', async (testContext) => {
    let page = await openNewInvoice(testContext)
    let before = await konceptCount()

    assert.equal(await saved(page).count(), 0, 'an untouched form claimed a write')
    assert.equal(await konceptCount(), before, 'opening the form founded a koncept')
  })

  it('writes on the first entered value and says when', async (testContext) => {
    let page = await openNewInvoice(testContext)
    let before = await konceptCount()

    await page.locator('#field-customer-name').fill('Knihovna Příklad')
    await page.locator('#field-customer-name').blur()
    await saved(page).waitFor()

    /* One digit or two: cs-CZ writes 9:05 rather than 09:05, and `domain/dates.ts` says that is
       how a time is written here. A regex demanding two would be green all afternoon and red
       before ten. */
    assert.match((await saved(page).textContent()) ?? '', /^Uloženo \d{1,2}:\d{2}$/)
    assert.equal(await konceptCount(), before + 1, 'the first value founded no koncept')

    let written = (await app.repository.listInvoices(new Date().getFullYear())).find(
      (invoice) => invoice.customer.name === 'Knihovna Příklad',
    )
    assert.ok(written, 'the koncept carries none of what was typed')
    assert.equal(written.number, null, 'the write spent a number on a koncept')
  })

  /*
   * The condition the whole no-dialog decision rests on: *„autosave musí zapsat i poslední změnu
   * před odchodem"*. The value is put on the field without leaving it, so nothing but the exit
   * can have written it.
   */
  it('takes the change still under the cursor with it when the page is left', async (testContext) => {
    let page = await openNewInvoice(testContext)

    await page.locator('#field-customer-name').fill('Knihovna Odchodová')
    await page.locator('#field-customer-name').blur()
    await saved(page).waitFor()

    await page.locator('#field-note').focus()
    await page.keyboard.type('Rozepsané a neopuštěné')

    let written = page.waitForResponse(
      (response) => response.request().method() === 'POST' && response.status() === 200,
    )
    await crumb(page).click()
    await written
    await page.waitForFunction(() => window.navigation.transition === null)

    let koncept = (await app.repository.listInvoices(new Date().getFullYear())).find(
      (invoice) => invoice.customer.name === 'Knihovna Odchodová',
    )
    assert.ok(koncept, 'the koncept is gone')
    assert.equal(
      koncept.note,
      'Rozepsané a neopuštěné',
      'the last change went out of the door with the reader',
    )
  })

  it('asks nothing on the way out, whatever is half-typed', async (testContext) => {
    let page = await openNewInvoice(testContext)

    await page.locator('#field-note').focus()
    await page.keyboard.type('Nedokončeno')
    await crumb(page).click()

    await page.waitForFunction(() => window.navigation.transition === null)
    assert.equal(await page.locator('dialog[open]').count(), 0, 'leaving a koncept asked')
  })
})

/**
 * *Neuložené změny* — the one question this app asks on the way out (`5f`).
 *
 * The screen it belongs to is the other model entirely: changes wait for a press there, because
 * each save files a version of the document and a line of history. So the window's claim is true
 * here and false on the koncept, which is the whole of why it stands on one screen and not the
 * other.
 */
describe('leaving the editing of an issued invoice', () => {
  async function openIssuedEdit(testContext: TestContext): Promise<Page> {
    let invoices = await app.repository.listInvoices(new Date().getFullYear())
    let issued = invoices.find((invoice) => invoice.status === 'issued')
    assert.ok(issued, 'the fixtures no longer contain an issued invoice')

    let page = await app.openPage(testContext)

    await page.goto(routes.invoices.edit.href({ id: issued.id }))
    await page.waitForLoadState('networkidle')

    return page
  }

  function card(page: Page) {
    return page.locator('dialog[open]')
  }

  it('does not write itself, and keeps the press that says what the save costs', async (testContext) => {
    let page = await openIssuedEdit(testContext)

    assert.equal(await page.locator('button[value="save"]').textContent(), 'Uložit změny')
    assert.equal(
      await page.locator('button[value="save-and-preview"]').textContent(),
      'Uložit a zobrazit náhled',
      'the editing of an issued invoice lost a verb it still performs',
    )
    assert.equal(
      await page.locator('main form [role="status"]').count(),
      0,
      'it claims to save itself',
    )
    assert.equal(await page.getByRole('link', { name: 'Zahodit změny' }).count(), 1)
  })

  it('asks before an exit that would lose the changes, and Zpět stays', async (testContext) => {
    let page = await openIssuedEdit(testContext)
    let here = page.url()

    await page.locator('#field-note').fill('Rozepsaná oprava')
    await page.getByLabel('Cesta ke stránce').getByRole('link', { name: 'Faktury vydané' }).click()

    await card(page).waitFor()
    assert.match((await card(page).textContent()) ?? '', /Neuložené změny/)
    assert.match((await card(page).textContent()) ?? '', /nejsou uložené/)

    await page.getByRole('button', { name: 'Zpět' }).click()
    await card(page).waitFor({ state: 'detached' })

    assert.equal(page.url(), here, 'Zpět left the form anyway')
    assert.equal(await page.locator('#field-note').inputValue(), 'Rozepsaná oprava')
  })

  it('lets the exit through once the changes are thrown away', async (testContext) => {
    let page = await openIssuedEdit(testContext)

    await page.locator('#field-note').fill('Tohle se zahodí')
    await page.getByLabel('Cesta ke stránce').getByRole('link', { name: 'Faktury vydané' }).click()
    await card(page).waitFor()

    await page.getByRole('button', { name: 'Zahodit změny' }).click()
    await page.waitForURL((url) => url.pathname === routes.invoices.index.href())
  })

  it('saves on the way out, and then lets the exit through', async (testContext) => {
    let page = await openIssuedEdit(testContext)
    let form = page.url()

    await page.locator('#field-note').fill('Uloženo při odchodu')
    await page.getByLabel('Cesta ke stránce').getByRole('link', { name: 'Faktury vydané' }).click()
    await card(page).getByRole('button', { name: 'Uložit změny' }).click()
    await page.waitForURL((url) => url.pathname === routes.invoices.index.href())

    await page.goto(form)
    assert.equal(await page.locator('#field-note').inputValue(), 'Uloženo při odchodu')
  })

  /* The refusal is a redirect too, so it must not pass for the save. */
  it('stays with the changes when the sign-in is gone and nothing was saved', async (testContext) => {
    let page = await openIssuedEdit(testContext)
    let here = page.url()

    await page.locator('#field-note').fill('Tohle se neuložilo')
    await page.getByLabel('Cesta ke stránce').getByRole('link', { name: 'Faktury vydané' }).click()
    await card(page).waitFor()
    await page.context().clearCookies()
    let refused = page.waitForResponse((response) => response.request().method() === 'POST')
    await card(page).getByRole('button', { name: 'Uložit změny' }).click()
    assert.equal((await refused).status(), 303)

    /* The question still stands, which a save taken for done would have closed on its way out. */
    await card(page).getByRole('button', { name: 'Zpět' }).click()
    await card(page).waitFor({ state: 'detached' })
    assert.equal(page.url(), here)
    assert.equal(await page.locator('#field-note').inputValue(), 'Tohle se neuložilo')

    let invoices = await app.repository.listInvoices(new Date().getFullYear())
    assert.ok(!invoices.some((invoice) => invoice.note === 'Tohle se neuložilo'), 'it was saved')
  })

  /* The head's own act, which the question has to recognise as an answer rather than ask about:
     it navigates to this same address, and the server redraws the form from the stored record. */
  it('throws the changes away from the head without asking', async (testContext) => {
    let page = await openIssuedEdit(testContext)
    let before = await page.locator('#field-note').inputValue()

    await page.locator('#field-note').fill('Tohle se nemá uložit')
    await page.getByRole('link', { name: 'Zahodit změny' }).click()
    await page.waitForFunction(
      (kept) => (document.getElementById('field-note') as HTMLInputElement).value === kept,
      before,
    )

    assert.equal(await card(page).count(), 0, 'discarding from the head asked about itself')
  })

  it('asks nothing when nothing was typed', async (testContext) => {
    let page = await openIssuedEdit(testContext)

    await page.getByLabel('Cesta ke stránce').getByRole('link', { name: 'Faktury vydané' }).click()
    await page.waitForURL((url) => url.pathname === routes.invoices.index.href())

    assert.equal(await card(page).count(), 0, 'an untouched form asked on the way out')
  })
  /* A form being sent goes through: taken later by its address, the sign-out would be a `GET`,
     which nothing answers. Last in the file, since its pages share one sign-in. */
  it('signs out from a changed form', async (testContext) => {
    let page = await openIssuedEdit(testContext)

    await page.locator('#field-note').fill('Tohle odhlášení zahodí')
    await page.getByRole('button', { name: 'Odhlásit se' }).click()

    await page.getByRole('heading', { name: 'Jste odhlášeni' }).waitFor()
  })
})
