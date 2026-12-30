import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { createInvoiceRepository } from '../../../data/invoice-repository.server.ts'
import { addTestPerson } from '../../../data/test-repository.server.ts'
import { AUTHOR, customer, ISSUED_BY, plan } from '../../../data/test-data.server.ts'
import { today } from '../../../domain/dates.ts'
import { FAKE_ACCOUNTS } from '../../../fake-people.ts'
import { routes } from '../../../routes.ts'
import { startTestApp } from '../../../test-app.server.ts'

/* The draft a rule left under a signer in no access group (`7p`), as the page shows it. */

const TITLE = 'Pravidlo opakování fakturu nevystavilo'
const CHOOSE = routes.settings.signatures.askSignatory.href()

type Draft = {
  /** The draft's page for one of the fake people, with ordinary spaces and no tags. */
  seenBy(account: keyof typeof FAKE_ACCOUNTS): Promise<{ html: string; text: string }>
  issue(): Promise<unknown>
}

async function withDraft(
  record: Parameters<typeof customer>[0],
  run: (draft: Draft) => Promise<void>,
): Promise<void> {
  let app = await startTestApp()
  try {
    let repository = createInvoiceRepository(app.database())
    await addTestPerson(app.database())
    let { email: administrator, name } = FAKE_ACCOUNTS.administrator
    await repository.recordSignIn(administrator, name, Temporal.Now.instant())
    let owner = await repository.createCustomer(customer(record), AUTHOR)
    let on = today()
    await repository.createRecurrencePlan(owner.id, plan({ startsOn: on }), AUTHOR)
    let at = Temporal.Now.instant()
    let hana = await repository.recordSignIn('hana@vednemesicnik.test', 'Hana Vzorová', at)
    await repository.appointSigner(administrator, hana.id)
    let written = await repository.runDueRecurrences(on, {
      at,
      signer: { personId: hana.id, standing: 'outside' },
    })
    let { id } = written.find(({ customerId }) => customerId === owner.id)!

    await run({
      issue: () => repository.issueInvoice(id, { displayName: ISSUED_BY, id: 'a1' }),
      async seenBy(account) {
        let browser = app.browser()
        await browser.signIn(FAKE_ACCOUNTS[account])
        let html = await textOf(browser.get(routes.invoices.detail.href({ id })))
        return { html, text: html.replace(/<[^>]+>/g, '').replaceAll(NBSP, ' ') }
      },
    })
  } finally {
    await app.close()
  }
}

describe('a draft a rule left because of the signer', () => {
  it('says what to do and why, and leads an administrator to the choice', async () => {
    await withDraft({}, async ({ issue, seenBy }) => {
      let administrator = await seenBy('editor')
      let member = await seenBy('colleague')

      for (let { text } of [administrator, member]) {
        assert.ok(text.includes(`${TITLE}Vystavte fakturu sami. Na dokladu bude vaše jméno`))
        assert.match(
          text,
          /Koncept vytvořen — účet Hana Vzorová nebyl v žádné ze skupin s přístupem · podle pravidla opakování/,
        )
      }
      assert.ok(administrator.html.includes(`href="${CHOOSE}"`))
      assert.equal(member.html.includes(CHOOSE), false)

      await issue()
      assert.equal((await seenBy('colleague')).text.includes(TITLE), false)
    })
  })

  it('says both reasons in one band while the address is missing', async () => {
    await withDraft({ city: '', street: '', zip: '' }, async ({ seenBy }) => {
      let { html, text } = await seenBy('editor')

      assert.equal(text.includes(TITLE), false)
      assert.match(text, /Fakturu nelze vystavit — 1 chybaDoplňte adresu odběratele/)
      assert.match(text, /Účet Hana Vzorová, který za spolek podepisuje, navíc nebyl/)
      assert.match(
        text,
        /chyběla adresa odběratele, účet Hana Vzorová nebyl v žádné ze skupin s přístupem/,
      )
      assert.equal(html.includes(CHOOSE), false)
    })
  })
})
