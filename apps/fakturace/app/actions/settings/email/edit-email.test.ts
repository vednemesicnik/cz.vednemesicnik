import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'

import { createInvoiceRepository } from '../../../data/invoice-repository.server.ts'
import { FAKE_ACCOUNTS } from '../../../fake-people.ts'
import { routes } from '../../../routes.ts'
import { startTestApp } from '../../../test-app.server.ts'

const PAGE = routes.settings.email.href()

describe('E‑maily (9j)', () => {
  it('saves both texts, an empty one too, and nothing beside them', async () => {
    let app = await startTestApp()
    try {
      let browser = app.browser()
      await browser.signIn(FAKE_ACCOUNTS.editor)
      let repository = createInvoiceRepository(app.database())
      let before = await repository.getSettings()

      let saved = await browser.post(PAGE, {
        _csrf: await browser.csrfToken(PAGE),
        emailTemplate: 'Dobrý den,\r\nposíláme {cislo}.',
        reminderTemplate: '',
      })

      assert.equal(saved.headers.get('Location'), PAGE)
      assert.match(await textOf(browser.get(PAGE)), /Nastavení uloženo/)
      assert.deepEqual(await repository.getSettings(), {
        ...before,
        invoice: {
          ...before.invoice,
          emailTemplate: 'Dobrý den,\nposíláme {cislo}.',
          reminderTemplate: '',
        },
      })
    } finally {
      await app.close()
    }
  })
})
