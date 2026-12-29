import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Page } from 'playwright'
import { createTestServer } from 'remix/node-fetch-server/test'
import { beforeAll, describe, it, type TestContext } from 'remix/test'

import { startApp, type AppHarness } from '../../../e2e-harness.server.ts'
import { routes } from '../../../routes.ts'

/**
 * *Načíst z ARES* as somebody at the form meets it (`9c/5`), on the harness's local register —
 * `10101013` is found, `30303030` does not answer, and nothing leaves the machine.
 *
 * The route tests prove the round trip. What they cannot see is the island's half: that typing
 * asks nothing, that a press fills the block without leaving the page, and that an answer landing
 * after somebody typed into the block is thrown away.
 */

const MARKER = 'the same document'

const LOOKUP_PATH = routes.registry.lookup.href()

let app: AppHarness

beforeAll(async () => {
  app = await startApp()
})

async function openNewInvoice(
  testContext: TestContext,
): Promise<{ lookups: string[]; page: Page }> {
  let server = await createTestServer(app.handler)
  let page = await testContext.serve(server)
  await page.context().addCookies([{ ...app.signInCookie, url: server.baseUrl }])

  let lookups: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === LOOKUP_PATH) lookups.push(request.url())
  })

  await page.goto(routes.invoices.new.href())
  await page.waitForLoadState('networkidle')
  await page.evaluate((marker) => Object.assign(window, { __e2eDocument: marker }), MARKER)

  return { lookups, page }
}

async function sameDocument(page: Page): Promise<boolean> {
  return (await page.evaluate(() => Reflect.get(window, '__e2eDocument') ?? null)) === MARKER
}

function answer(page: Page) {
  return page.locator('#registry-answer')
}

/** The head's readout, which says `Uloženo HH:MM` once the form has written itself. */
function saved(page: Page) {
  return page.locator('[role="status"]').filter({ hasText: 'Uloženo' })
}

/**
 * The address the koncept got when the form first wrote itself.
 *
 * Read off the form rather than off the location bar, because nothing navigated: the first write
 * is what gives a new invoice an id, and the answer points the form at it so that every later
 * write — and every press — belongs to that row instead of making a second one.
 */
async function konceptPath(page: Page): Promise<string> {
  let action = await page.locator('#invoice-form').getAttribute('action')
  assert.ok(action, 'the form carries no action')

  let path = new URL(action, page.url()).pathname
  assert.notEqual(path, routes.invoices.create.href(), 'the form still posts to the collection')

  return path
}

describe('Načíst z ARES on a new invoice', () => {
  it('asks nothing while the IČO is typed, and fills the block on the press', async (testContext) => {
    let { lookups, page } = await openNewInvoice(testContext)

    await page.locator('#field-customer-name').fill('Napsané jméno')
    await page.locator('#field-customer-identificationNumber').pressSequentially('10101013')
    await page.locator('#field-customer-identificationNumber').blur()
    assert.deepEqual(lookups, [], 'typing the IČO asked the register')

    await page.locator('button[value="lookup-registry"]').click()
    await page.locator('#registry-answer[data-registry-answer="found"]').waitFor()

    assert.equal(lookups.length, 1)
    assert.equal(await page.locator('#field-customer-name').inputValue(), 'Město Příklad')
    assert.equal(await page.locator('#field-customer-taxNumber').inputValue(), 'CZ10101013')
    assert.equal(await answer(page).textContent(), 'Název, adresa a DIČ načteny z ARES.')
    assert.ok(await sameDocument(page), 'the lookup was a round trip')
  })

  it('puts the answer away at the first change of the IČO', async (testContext) => {
    let { page } = await openNewInvoice(testContext)

    await page.locator('#field-customer-identificationNumber').fill('10101013')
    await page.locator('button[value="lookup-registry"]').click()
    await page.locator('#registry-answer[data-registry-answer="found"]').waitFor()

    await page.locator('#field-customer-identificationNumber').fill('1010101')

    assert.equal(await answer(page).getAttribute('data-registry-answer'), null)
    assert.equal(
      await page
        .locator('#field-customer-identificationNumber')
        .getAttribute('data-registry-answer'),
      null,
    )
  })

  it('writes nothing from an answer that lands after somebody typed into the block', async (testContext) => {
    let { lookups, page } = await openNewInvoice(testContext)

    /*
     * The real answer, fetched first and held: `route.abort()` alone would prove only that a
     * missing answer writes nothing, which is a different claim.
     */
    let routed = Promise.withResolvers<void>()
    let release = Promise.withResolvers<void>()
    await page.route(
      (url) => url.pathname === LOOKUP_PATH,
      async (route) => {
        let response = await route.fetch()
        routed.resolve()
        await release.promise
        await route.fulfill({ response })
      },
    )

    await page.locator('#field-customer-identificationNumber').fill('10101013')
    await page.locator('button[value="lookup-registry"]').click()
    await routed.promise

    await page.locator('#field-customer-name').fill('Napsané po stisku')

    // A second press while the first is out asks nothing more.
    await page.locator('button[value="lookup-registry"]').click()

    let landed = page.waitForResponse(
      (response) => new URL(response.url()).pathname === LOOKUP_PATH,
    )
    release.resolve()
    await landed
    // Time for the island to read the body it would have written. Nothing on the page changes
    // when it is thrown away, so there is no element to wait for instead.
    await page.waitForTimeout(100)

    assert.equal(lookups.length, 1, 'a press while one was out became a second query')
    assert.equal(await page.locator('#field-customer-name').inputValue(), 'Napsané po stisku')
    assert.equal(await answer(page).getAttribute('data-registry-answer'), null)
    assert.ok(await sameDocument(page))
  })

  it('shows amber when the register does not answer, and the koncept still saves', async (testContext) => {
    let { page } = await openNewInvoice(testContext)

    await page.locator('#field-customer-name').fill('Napsané jméno')
    await page.locator('#field-customer-identificationNumber').fill('30303030')
    await page.locator('button[value="lookup-registry"]').first().click()
    await page.locator('#registry-answer[data-registry-answer="unreachable"]').waitFor()

    assert.equal(await answer(page).locator('button', { hasText: 'Zkusit znovu' }).count(), 1)
    assert.equal(await page.locator('#field-customer-name').inputValue(), 'Napsané jméno')

    /* The koncept is written whatever the register said. The form saves itself, so there is no
       press to make here — leaving the field is the whole of it, and the head says so. */
    await page.locator('#field-customer-name').blur()
    await saved(page).waitFor()
  })

  it('refuses an IČO that cannot be one at its field, without asking the register', async (testContext) => {
    let { lookups, page } = await openNewInvoice(testContext)

    await page.locator('#field-customer-identificationNumber').fill('1234')
    await page.locator('button[value="lookup-registry"]').click()
    await page.locator('#field-customer-identificationNumber-error').waitFor()

    assert.deepEqual(lookups, [])
    assert.equal(
      await page.locator('#field-customer-identificationNumber-error').textContent(),
      'IČO musí mít osm číslic.',
    )
    assert.equal(
      await page.locator('#field-customer-identificationNumber').getAttribute('aria-invalid'),
      'true',
    )
  })
})

/*
 * The island owns the block, so every other round trip that redraws the form has to reach its
 * fields too — a hydrated island is rendered again rather than mounted anew.
 */
describe('the billing block after a round trip', () => {
  it('shows the customer Načíst picked', async (testContext) => {
    let { page } = await openNewInvoice(testContext)
    let customer = (await app.repository.listCustomers()).find((each) => each.street !== '')
    assert.ok(customer)

    await page.locator('#field-customer-name').fill('Napsané jméno')
    await page.locator('#customerId').selectOption(customer.id)
    await page.locator('button[value="pick-customer"]').click()
    await page.waitForFunction(
      (name) => (document.querySelector('#field-customer-name') as HTMLInputElement).value === name,
      customer.name,
    )

    assert.equal(await page.locator('#field-customer-street').inputValue(), customer.street)
  })
})

describe('Načíst z ARES beside the form’s other acts', () => {
  it('lets the form write itself while the register is still being asked', async (testContext) => {
    let { page } = await openNewInvoice(testContext)

    // A submission already made on this page is what the repeat-submission guard remembers.
    let picked = page.waitForResponse((response) => response.request().method() === 'POST')
    await page.locator('button[value="pick-customer"]').click()
    await picked
    /* Waited out by its transition rather than by `networkidle`, which the page reached before
       the press and a same-document round trip does not reset. */
    await page.waitForFunction(() => window.navigation.transition === null)

    let release = Promise.withResolvers<void>()
    let routed = Promise.withResolvers<void>()
    await page.route(
      (url) => url.pathname === LOOKUP_PATH,
      async (route) => {
        let response = await route.fetch()
        routed.resolve()
        await release.promise
        await route.fulfill({ response }).catch(() => {})
      },
    )

    await page.locator('#field-customer-name').fill('Napsané jméno')
    await page.locator('#field-customer-identificationNumber').fill('10101013')
    await page.locator('button[value="lookup-registry"]').click()
    await routed.promise

    /* The wait the lookup draws holds no submission, so the write a field left sets off is not
       swallowed by it — the two are different acts, and the head says the second one landed. */
    await page.locator('#field-customer-street').fill('Ulice 1')
    await page.locator('#field-customer-street').blur()
    await saved(page).waitFor()
    release.resolve()
  })

  it('takes the band’s bullet for a name the register filled', async (testContext) => {
    let { page } = await openNewInvoice(testContext)

    /* A koncept with no name, written by the form itself and then opened again: the band names
       the missing name. Its address comes off the form, which is where the first write put it. */
    await page.locator('#field-note').fill('Bez jména')
    await page.locator('#field-note').blur()
    await saved(page).waitFor()
    await page.goto(`${await konceptPath(page)}/edit`)
    await page.waitForLoadState('networkidle')
    let bullet = page.locator('a[href="#field-customer-name"]')
    assert.equal(await bullet.count(), 1, 'the band names no missing customer name')

    await page.locator('#field-customer-identificationNumber').fill('10101013')
    await page.locator('button[value="lookup-registry"]').click()
    await page.locator('#registry-answer[data-registry-answer="found"]').waitFor()

    await bullet.waitFor({ state: 'detached' })
    assert.equal(await page.locator('#field-customer-name').getAttribute('aria-invalid'), null)
  })
})
