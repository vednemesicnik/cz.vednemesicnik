import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Page } from 'playwright'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { today } from '../../../domain/dates.ts'
import { startTestPages, type TestPages } from '../../../test-page.server.ts'
import { routes } from '../../../routes.ts'

/** The form of a standing order in a browser: what its two islands do for each other. */

let app: TestPages
let customerId: string

beforeAll(async () => {
  app = await startTestPages()
  let [customer] = await app.repository.listCustomers()
  if (customer === undefined) throw new Error('the fixtures carry no customer')
  customerId = customer.id
})

afterAll(() => app.close())

const START = today().add({ days: 40 })

async function openForm(page: Page): Promise<void> {
  await page.goto(routes.customers.recurrence.blank.href({ id: customerId }))
  await page.waitForLoadState('networkidle')
}

function description(page: Page, position = 0) {
  return page.locator('[name="item.description"]').nth(position)
}

/** Saves a new rule by Enter in its name, and hands back its ID from the address of its page. */
async function setUpRule(page: Page, name: string): Promise<string> {
  await openForm(page)
  await page.getByRole('radio', { name: 'Ročně' }).check()
  await page.locator('[name="startsOn"]').fill(START.toString())
  await description(page).fill('Ročenka')
  await page.locator('[name="item.unitPrice"]').fill('1 000')
  await page.getByLabel(/^Název.pravidla/).fill(name)
  await page.keyboard.press('Enter')

  await page.getByRole('heading', { level: 1, name }).waitFor()
  return new URL(page.url()).pathname.split('/').at(-1) ?? ''
}

describe('the form of a standing order', () => {
  it('shows the dates and the marks for what is chosen, without a save', async (testContext) => {
    let page = await app.openPage(testContext)
    await openForm(page)
    await description(page).fill('Dílna ')
    await page.getByRole('button', { name: /^Vložit měsíc/ }).click()
    assert.equal(await description(page).inputValue(), 'Dílna {mesic}')

    await page.getByRole('radio', { name: 'Měsíčně' }).check()
    await page.locator('[name="startsOn"]').fill(START.toString())

    await page
      .getByRole('status')
      .getByText(/^První.faktura/)
      .waitFor()
    await page.getByText(/^Na.faktuře.z/).waitFor()
    assert.equal(await page.getByText('Dílna {mesic}', { exact: true }).count(), 0)
  })

  it('takes the dates away where the server does not answer, rather than show old ones', async (testContext) => {
    let page = await app.openPage(testContext)
    await openForm(page)
    let dates = page.getByRole('status').getByText(/^Termíny.zatím/)
    await dates.waitFor()
    await page.route('**/recurrence/schedule?*', (route) => route.abort())
    await page.getByRole('radio', { name: 'Měsíčně' }).check()

    await dates.waitFor({ state: 'detached' })
  })

  it('asks for the dates of what was chosen before the script came', async (testContext) => {
    let page = await app.openPage(testContext)
    let release = () => {}
    let isReleased = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/assets/**', async (route) => {
      if (route.request().resourceType() === 'script') await isReleased
      await route.continue()
    })
    await page.goto(routes.customers.recurrence.blank.href({ id: customerId }), {
      waitUntil: 'commit',
    })
    await page.getByRole('radio', { name: 'Měsíčně' }).check()
    await page.locator('[name="startsOn"]').fill(START.toString())
    release()

    await page
      .getByRole('status')
      .getByText(/^První.faktura/)
      .waitFor()
  })

  it('holds its own rule after a jump in the history from the form of another', async (testContext) => {
    let page = await app.openPage(testContext)
    let first = await setUpRule(page, 'Nájem sálu')
    let second = await setUpRule(page, 'Pronájem dílny')
    let name = page.locator('[name="name"]')
    let tab = routes.customers.recurrence.index.href({ id: customerId })
    let edit = routes.customers.recurrence.edit
    let follow = (href: string) => page.locator(`main a[href="${href}"]`).first().click()
    let rule = (planId: string) => routes.customers.recurrence.rule.href({ id: customerId, planId })

    await page.goto(edit.href({ id: customerId, planId: first }))
    await page.waitForLoadState('networkidle')
    await follow(rule(first))
    await follow(tab)
    await follow(rule(second))
    await follow(edit.href({ id: customerId, planId: second }))
    await page.waitForFunction(() => document.querySelector('[name="name"]') !== null)
    assert.equal(await name.inputValue(), 'Pronájem dílny')

    await page.evaluate(() => history.go(-4))
    await page.waitForURL(`**${edit.href({ id: customerId, planId: first })}`)
    await page.waitForFunction(
      () => document.querySelector<HTMLInputElement>('[name="name"]')?.value === 'Nájem sálu',
    )
  })

  it('puts a mark where the caret stands', async (testContext) => {
    let page = await app.openPage(testContext)
    await openForm(page)
    await description(page).fill('Dílna za a tisk')
    await description(page).evaluate((input: HTMLInputElement) => input.setSelectionRange(9, 9))
    await page.getByRole('button', { name: /^Vložit rok/ }).click()

    assert.equal(await description(page).inputValue(), 'Dílna za {rok}a tisk')
  })

  it('adds and removes items, keeping what the others hold', async (testContext) => {
    let page = await app.openPage(testContext)
    await openForm(page)
    await description(page).fill('První')
    await page.getByRole('button', { name: 'Přidat položku' }).click()
    await page.keyboard.type('Druhá')
    await page.locator('[name="item.unitPrice"]').nth(1).fill('250,50')
    await page.getByRole('button', { name: /^Odebrat položku.1$/ }).click()

    assert.equal(await description(page).count(), 1)
    assert.equal(await description(page).inputValue(), 'Druhá')
    assert.ok(await description(page).evaluate((input) => input === document.activeElement))
    assert.equal(await page.getByText(/^250,50.Kč$/).count(), 2)
  })

  it('saves by Enter in a field, and never presses a button of an item', async (testContext) => {
    let page = await app.openPage(testContext)
    await setUpRule(page, 'Ročenka pro knihovnu')
    let plans = await app.repository.listCustomerRecurrencePlans(customerId)
    assert.equal(plans.at(-1)?.items[0]?.description, 'Ročenka')
  })
})
