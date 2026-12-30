import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'

import { createInvoiceRepository } from '../../../data/invoice-repository.server.ts'
import { FAKE_ACCOUNTS } from '../../../fake-people.ts'
import { routes } from '../../../routes.ts'
import { startTestApp } from '../../../test-app.server.ts'

const PAGE = routes.settings.units.href()

describe('Měrné jednotky (9k)', () => {
  it('saves the rows, an emptied one left out, and gives a refused list back as it was typed', async () => {
    let app = await startTestApp()
    try {
      let browser = app.browser()
      await browser.signIn(FAKE_ACCOUNTS.editor)
      let _csrf = await browser.csrfToken(PAGE)
      let units = async () => (await createInvoiceRepository(app.database()).getSettings()).units

      let saved = await browser.post(PAGE, { _csrf, unit: ['ks', '', 'norm. strana'] })
      assert.equal(saved.headers.get('Location'), PAGE)
      assert.match(await textOf(browser.get(PAGE)), /Nastavení uloženo/)
      assert.deepEqual(await units(), ['ks', 'norm. strana'])

      let refused = await browser.post(PAGE, { _csrf, unit: ['ks', 'velmi dlouhý popis'] })
      assert.equal(refused.status, 400)
      let page = await textOf(refused)
      assert.match(page, /Zkraťte jednotku na nejvýš 12 znaků\./)
      assert.match(page, /value="velmi dlouhý popis"/)
      assert.deepEqual(await units(), ['ks', 'norm. strana'])
    } finally {
      await app.close()
    }
  })
})
