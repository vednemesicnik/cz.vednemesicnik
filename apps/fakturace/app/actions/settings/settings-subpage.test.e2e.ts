import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Page } from 'playwright'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { startTestPages, type TestPages } from '../../test-page.server.ts'

let app: TestPages

beforeAll(async () => {
  app = await startTestPages()
})

afterAll(() => app.close())

let windowTop = (page: Page) => page.evaluate(() => Math.round(window.scrollY))

/** Opens the units from Settings, and says where the window stood when they were opened. */
async function openUnits(page: Page): Promise<number> {
  await page.goto(routes.settings.index.href())
  await page.waitForLoadState('networkidle')
  let link = page.getByRole('link', { name: 'Upravit jednotky' })
  await link.scrollIntoViewIfNeeded()
  let top = await windowTop(page)
  await link.click()
  await page.getByRole('heading', { level: 1, name: 'Měrné jednotky' }).waitFor()
  return top
}

async function returnToSettings(page: Page): Promise<void> {
  await page.getByRole('main').getByRole('link', { exact: true, name: 'Nastavení' }).click()
  await page.getByRole('heading', { level: 1, name: 'Nastavení' }).waitFor()
}

describe('the way back to Settings', () => {
  it('leads where somebody stood, also after a save, and shows what the save changed', async (testContext) => {
    let page = await app.openPage(testContext)
    let top = await openUnits(page)
    assert.ok(top > 0)

    await page.getByRole('button', { name: 'Odebrat 1. jednotku' }).click()
    await page.getByRole('button', { name: 'Uložit' }).click()
    await page.getByText('Nastavení uloženo').waitFor()
    await returnToSettings(page)

    await page.waitForFunction((expected) => Math.round(window.scrollY) === expected, top)
    assert.equal(await page.getByText('7 měrných jednotek.').count(), 1)
  })

  it('leads to the top for somebody who came from elsewhere', async (testContext) => {
    let page = await app.openPage(testContext)
    await page.goto(routes.settings.units.href())
    await page.waitForLoadState('networkidle')

    await returnToSettings(page)

    assert.equal(await windowTop(page), 0)
  })
})
