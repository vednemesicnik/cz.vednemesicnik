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
      await page
        .locator('input[type=file]')
        .setInputFiles({ buffer: PNG, mimeType: 'image/png', name: 'podpis.png' })
      await page.getByAltText('Vybraný podpis').waitFor()

      await page.getByRole('button', { name: 'Nahrát' }).click()

      let stored = page.getByAltText('Nahraný podpis')
      await stored.waitFor({ timeout: 5000 })
      assert.match((await stored.getAttribute('src')) ?? '', /^\/signature\//, attempt)
      assert.equal(await page.getByRole('button', { name: 'Nahrát' }).count(), 0, attempt)
      assert.equal(await page.getByRole('button', { name: 'Odebrat' }).count(), 1, attempt)
    }
  })
})
