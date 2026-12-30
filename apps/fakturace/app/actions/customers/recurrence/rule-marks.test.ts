import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { describe, it } from 'remix/test'

import { createInvoiceRepository } from '../../../data/invoice-repository.server.ts'
import { recurrencePlans } from '../../../data/schema.generated.ts'
import { customer, plan } from '../../../data/test-data.server.ts'
import { authorOf } from '../../../domain/person.ts'
import { FAKE_ACCOUNTS } from '../../../fake-people.ts'
import { routes } from '../../../routes.ts'
import { startTestApp } from '../../../test-app.server.ts'

/* Who created a standing order and who changed it last (`1i`, `1k`), through the whole app. */

const DAY = String.raw`\d+\. \d+\. \d{4}`

describe('a standing order', () => {
  it('says who created it, who changed it last and who stopped it', async () => {
    let app = await startTestApp()
    try {
      let repository = createInvoiceRepository(app.database())
      let signIn = async (email: string, name: string) =>
        authorOf(await repository.recordSignIn(email, name, Temporal.Now.instant()))
      let eva = await signIn('eva@vednemesicnik.test', 'Eva Vzorová')
      let jan = await signIn('jan@vednemesicnik.test', 'Jan Vzorový')
      let { id } = await repository.createCustomer(customer(), eva)
      let { id: planId } = await repository.createRecurrencePlan(id, plan(), eva)

      let browser = app.browser()
      await browser.signIn(FAKE_ACCOUNTS.editor)
      let see = async () => {
        let html = await textOf(browser.get(routes.customers.recurrence.rule.href({ id, planId })))
        return html.replace(/<style.*?<\/style>|<[^>]*>/gs, '')
      }
      assert.match(
        await see(),
        new RegExp(`Založeno${DAY} · Eva VzorováZměněno${DAY} · Eva Vzorová`),
      )

      await repository.updateRecurrencePlan(planId, plan(), jan)
      assert.match(
        await see(),
        new RegExp(`Založeno${DAY} · Eva VzorováZměněno${DAY} · Jan Vzorový`),
      )

      await repository.endRecurrence(planId, jan)
      let ended = await see()
      assert.match(ended, new RegExp(`ukončeno ${DAY} · Jan Vzorový`))
      assert.match(ended, new RegExp(`Založeno${DAY} · Eva Vzorová`))

      let forgotten = { created_at: null, created_by_person_id: null }
      await app.database().updateMany(recurrencePlans, forgotten, { where: { id: planId } })
      assert.match(await see(), /ZaloženonezaznamenánoZměněno/)
    } finally {
      await app.close()
    }
  })
})
