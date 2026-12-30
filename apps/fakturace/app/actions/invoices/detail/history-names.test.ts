import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'

import { createInvoiceRepository } from '../../../data/invoice-repository.server.ts'
import { invoiceEvents, people } from '../../../data/schema.generated.ts'
import { draft } from '../../../data/test-data.server.ts'
import { SCHEDULER } from '../../../domain/recurrence.ts'
import { INVOICE_SPREADSHEET } from '../../../domain/spreadsheet-source.ts'
import { FAKE_ACCOUNTS } from '../../../fake-people.ts'
import { routes } from '../../../routes.ts'
import { startTestApp } from '../../../test-app.server.ts'

/* Whom the history of an invoice names (`7l`), through the whole app. */

const NAME = 'Jan Vzorový'

type TestApp = Awaited<ReturnType<typeof startTestApp>>

async function withApp(run: (app: TestApp) => Promise<void>): Promise<void> {
  let app = await startTestApp()
  try {
    await run(app)
  } finally {
    await app.close()
  }
}

/** An invoice Jan drafted and issued, and its history as somebody else reads it. */
async function anInvoice(app: TestApp) {
  let repository = createInvoiceRepository(app.database())
  let signIn = (email: string, name: string) =>
    repository.recordSignIn(email, name, Temporal.Now.instant())
  let jan = await signIn('jan@vednemesicnik.test', NAME)
  let { id } = await repository.createDraft(draft(), jan)
  await repository.issueInvoice(id, jan)

  let browser = app.browser()
  await browser.signIn(FAKE_ACCOUNTS.editor)
  return {
    history: async () => {
      let html = await textOf(browser.get(routes.invoices.detail.href({ id })))
      return html
        .slice(html.indexOf('>Historie</h2>'), html.indexOf('Záznamy nejde smazat.'))
        .replace(/<style.*?<\/style>|<[^>]*>/gs, '')
    },
    id,
    jan,
    signIn,
  }
}

describe('whom the history of an invoice names', () => {
  it('tells two people of one name apart by their addresses, and only them', async () => {
    await withApp(async (app) => {
      let { history, signIn } = await anInvoice(app)
      let alone = await history()
      assert.match(alone, new RegExp(`Vystaveno · ${NAME}`))
      assert.doesNotMatch(alone, /jan@/)

      await signIn('jan.druhy@vednemesicnik.test', NAME)
      assert.match(await history(), new RegExp(`Vystaveno · ${NAME}, jan@vednemesicnik\\.test`))
    })
  })

  it('calls a renamed account by its name of today', async () => {
    await withApp(async (app) => {
      let { history, jan } = await anInvoice(app)
      await app
        .database()
        .updateMany(people, { display_name: 'Jan Nový' }, { where: { id: jan.id } })
      assert.match(await history(), /Vystaveno · Jan Nový/)
    })
  })

  it('says where a row nobody made by hand came from', async () => {
    await withApp(async (app) => {
      let { history, id } = await anInvoice(app)
      let made = (by: string) =>
        app
          .database()
          .updateMany(invoiceEvents, { by, person_id: null }, { where: { invoice_id: id } })
      await made(INVOICE_SPREADSHEET.name)
      assert.match(await history(), /Vystaveno · z původní tabulky faktur/)
      await made(SCHEDULER.name)
      assert.match(await history(), /Vystaveno · podle pravidla opakování/)
    })
  })
})
