import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { routes } from '../../../routes.ts'
import { startTestPages, type TestPages } from '../../../test-page.server.ts'

/*
 * What is left of a chosen file once the server has answered. The runtime draws the island again
 * with new props and keeps its state, which no answer of the server shows.
 */

/** One transparent pixel. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

const CHOSEN = { buffer: PNG, mimeType: 'image/png', name: 'podpis.png' }

let app: TestPages

beforeAll(async () => {
  app = await startTestPages()
})

afterAll(() => app.close())

describe('uploading a signature', () => {
  it('shows the stored one once it is stored, the same file sent again included', async (testContext) => {
    let page = await app.openPage(testContext)
    await page.goto(routes.signature.index.href())
    await page.waitForLoadState('networkidle')

    for (let attempt of ['first', 'second']) {
      await page.locator('input[type=file]').setInputFiles(CHOSEN)
      await page.getByAltText('Vybraný podpis').waitFor()

      await page.getByRole('button', { name: 'Nahrát' }).click()

      let stored = page.getByAltText('Uložený podpis')
      await stored.waitFor({ timeout: 5000 })
      assert.match((await stored.getAttribute('src')) ?? '', /^\/signature\//, attempt)
      assert.equal(await page.getByRole('button', { name: 'Nahrát' }).count(), 0, attempt)
      assert.equal(await page.getByRole('button', { name: 'Odebrat' }).count(), 1, attempt)
    }
  })

  it('keeps a file chosen after an upload nobody answered', async (testContext) => {
    let page = await app.openPage(testContext)
    await page.goto(routes.signature.index.href())
    await page.waitForLoadState('networkidle')

    await page.route(`**${routes.signature.save.href()}`, (route) =>
      route.request().method() === 'POST' ? route.abort() : route.continue(),
    )
    await page.locator('input[type=file]').setInputFiles(CHOSEN)
    let unanswered = page.waitForEvent('requestfailed')
    await page.getByRole('button', { name: 'Nahrát' }).click()
    await unanswered

    await page.locator('input[type=file]').setInputFiles({ ...CHOSEN, name: 'druhy.png' })
    await page.getByText('druhy.png').waitFor({ timeout: 5000 })
    assert.equal(await page.getByAltText('Vybraný podpis').count(), 1)
    assert.equal(await page.getByRole('button', { name: 'Nahrát' }).count(), 1)
  })

  it('keeps what stands in the area inside it on a narrow phone', async (testContext) => {
    let page = await app.openPage(testContext)
    await page.setViewportSize({ height: 740, width: 360 })
    await page.goto(routes.signature.index.href())
    await page.waitForLoadState('networkidle')

    let spilled = () =>
      page.locator('label:has(input[type=file])').evaluate((area) => {
        let box = area.getBoundingClientRect()
        return [...area.querySelectorAll('img, span')]
          .map((part) => part.getBoundingClientRect())
          .filter((part) => part.width > 0)
          .filter(
            (part) => part.right > box.right || part.bottom > box.bottom || part.top < box.top,
          ).length
      })

    assert.equal(await spilled(), 0)
    let name = `${'naskenovany-podpis-'.repeat(8)}.png`
    await page.locator('input[type=file]').setInputFiles({ ...CHOSEN, name })
    await page.getByAltText('Vybraný podpis').waitFor({ timeout: 5000 })
    assert.equal(await spilled(), 0)

    await page.getByRole('button', { name: 'Nahrát' }).click()
    await page.getByAltText('Uložený podpis').waitFor({ timeout: 5000 })
    assert.equal(await spilled(), 0)
  })

  it('leaves the server’s refusal behind once another file is chosen', async (testContext) => {
    let page = await app.openPage(testContext)
    await page.goto(routes.signature.index.href())
    await page.waitForLoadState('networkidle')

    let refusal = page.getByText('Vyberte soubor PNG o velikosti')
    await page
      .locator('input[type=file]')
      .setInputFiles({ ...CHOSEN, buffer: Buffer.from('no picture'), name: 'podpis.png' })
    await page.getByRole('button', { name: 'Nahrát' }).click()
    await refusal.first().waitFor({ timeout: 5000 })

    await page.locator('input[type=file]').setInputFiles(CHOSEN)
    await page.getByAltText('Vybraný podpis').waitFor({ timeout: 5000 })
    assert.equal(await refusal.count(), 0)
  })

  it('takes back what it said about a wrong file once another form is answered', async (testContext) => {
    let page = await app.openPage(testContext)
    await page.goto(routes.signature.index.href())
    await page.waitForLoadState('networkidle')
    if ((await page.getByAltText('Uložený podpis').count()) === 0) {
      await page.locator('input[type=file]').setInputFiles(CHOSEN)
      await page.getByRole('button', { name: 'Nahrát' }).click()
      await page.getByAltText('Uložený podpis').waitFor({ timeout: 5000 })
    }

    let refusal = page.getByRole('alert').filter({ hasText: 'PNG' })
    await page
      .locator('input[type=file]')
      .setInputFiles({ buffer: Buffer.from('text'), mimeType: 'text/plain', name: 'podpis.txt' })
    await refusal.waitFor({ timeout: 5000 })

    await page.getByRole('button', { name: 'Odebrat' }).click()
    await page.getByAltText('Uložený podpis').waitFor({ state: 'detached', timeout: 5000 })
    assert.equal(await refusal.count(), 0)
  })
})
