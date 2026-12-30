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

  router.get('/customers/c1/details', (context) =>
    context.render(
      <CustomerDetailsPage
        customer={customer}
        editor={EDITOR}
        personNames={new Map()}
        plans={[]}
      />,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/customers/c1/details'))
  assert.equal(response.status, 200)

  return await response.text()
}

/**
 * The way to deleting a customer, which is a link and not a card.
 *
 * The question has the act's own address (`10a`), so this screen carries a link to
 * `/customers/:id/delete` and nothing else.
 */
describe('the way to deleting a customer', () => {
  /* One link whatever the answer will be: whether the customer can be deleted is said at the
     question's own address. This screen is the offer — *„Offered even when it will be refused."* */
  it('offers the act as a link to its question', async () => {
    let html = await detailsHtml()

    assert.match(html, /<a[^>]*href="\/customers\/c0+1\/delete"/)
  })

  it('draws no card and switches nothing off', async () => {
    let html = await detailsHtml()

    assert.doesNotMatch(html, /role="dialog"/)
    assert.doesNotMatch(html, /\sinert[\s>=]/)
  })
})
