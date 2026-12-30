import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { routes } from '../../../../routes.ts'
import { startTestPages, type TestPages } from '../../../../test-page.server.ts'

let app: TestPages

beforeAll(async () => {
  app = await startTestPages()
})

afterAll(() => app.close())

describe('the rows of the units', () => {
  it('add and remove a row with the focus kept in the list, and save what is in them', async (testContext) => {
    let page = await app.openPage(testContext)
    await page.goto(routes.settings.units.href())
    await page.waitForLoadState('networkidle')
    let fields = page.getByRole('textbox')
    let focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
    let before = await fields.count()

    await page.getByRole('button', { name: 'Přidat jednotku' }).click()
    assert.equal(await fields.count(), before + 1)
    assert.equal(await focused(), `Zkratka ${before + 1}. jednotky`)
    await page.keyboard.type('balík')

    await page.getByRole('button', { name: 'Odebrat 1. jednotku' }).click()
    assert.equal(await fields.count(), before)
    assert.equal(await focused(), 'Zkratka 1. jednotky')

    await page.getByRole('button', { name: 'Uložit' }).click()
    await page.getByText('Nastavení uloženo').waitFor()
    let { units } = await app.repository.getSettings()
    assert.equal(units.length, before)
    assert.equal(units.at(-1), 'balík')
    assert.equal(units.includes('ks'), false)
  })

  it('leave the last row without a way to remove it', async (testContext) => {
    let page = await app.openPage(testContext)
    await page.goto(routes.settings.units.href())
    await page.waitForLoadState('networkidle')
    let remove = page.getByRole('button', { name: /^Odebrat \d+\. jednotku$/ })

    for (let left = await remove.count(); left > 1; left -= 1) await remove.first().click()

    assert.equal(await remove.count(), 0)
    assert.equal(await page.getByRole('textbox').count(), 1)
  })
})
