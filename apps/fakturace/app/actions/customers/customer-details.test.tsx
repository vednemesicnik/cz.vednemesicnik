import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { createSeedState } from '../../data/fixtures.server.ts'
import { CustomerDetailsPage } from './customer-details.tsx'
import { renderPages } from '../../test-middleware.server.ts'

/**
 * *Smazat* on Údaje, which is a link to a question and not a card this screen draws.
 *
 * What holds the record — invoices, money owed, rules — is counted by the question at its own
 * address, and this screen's whole part in it is the offer. `delete-question-route.test.tsx` is
 * where the counting is checked.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

async function detailsHtml(): Promise<string> {
  let customer = createSeedState().customers[0]
  assert.ok(customer, 'the fixtures no longer contain a customer')

  let router = createRouter({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
    ],
  })

  router.get('/customers/c1/udaje', (context) =>
    context.render(
      <CustomerDetailsPage
        customer={customer}
        editor={EDITOR}
        orgName="Vedneměsíčník, z. s."
        personNames={new Map()}
        plans={[]}
      />,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/customers/c1/udaje'))
  assert.equal(response.status, 200)

  return await response.text()
}

/**
 * The way to deleting a customer, which is a link and not a card.
 *
 * `10a` (90 Adresy a routování), since 2 Sep 2026: the question has the act's own address and the
 * card is a state — so this screen carries a link to `/customers/:id/smazat` and nothing else.
 * Without a script that link *is* the question, as a page; with one the island cancels it and
 * draws the card where the reader stands, which is why `data-ask` has to be on the anchor.
 */
describe('the way to deleting a customer', () => {
  /* One link whatever the answer will be: the screen no longer decides between the card that
     deletes and the card that refuses, because both are the same question and the far end is
     where it is answered. This screen is the offer — *„Offered even when it will be refused."* */
  it('offers the act as a link the island can take over', async () => {
    let html = await detailsHtml()

    assert.match(html, /<a[^>]*data-ask[^>]*href="\/customers\/c0+1\/smazat"/)
  })

  it('draws no card and switches nothing off', async () => {
    let html = await detailsHtml()

    assert.doesNotMatch(html, /role="dialog"/)
    assert.doesNotMatch(html, /\sinert[\s>=]/)
  })
})
