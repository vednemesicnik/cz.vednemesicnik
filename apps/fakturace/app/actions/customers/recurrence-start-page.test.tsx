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
import { today } from '../../domain/dates.ts'
import { RecurrenceStartPage } from './recurrence-start-page.tsx'
import { renderPages } from '../../test-middleware.server.ts'

/**
 * The invoice picker over the question about a new rule — `1g`.
 *
 * It draws its own backdrop rather than reaching for the confirmation card, so its
 * `aria-modal="true"` is a second place the same promise is made; this is what proves the shell
 * keeps it. The picker is also the last thing the `dialog` slot carries: a question is fetched
 * and opened where the reader stands, while this one is a screen and has a route of its own.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

async function startPageWith(picking: boolean): Promise<string> {
  let seed = createSeedState()
  let customer = seed.customers[0]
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

  router.get('/customers/c1/opakovani/nove', (context) =>
    context.render(
      <RecurrenceStartPage
        candidates={seed.invoices.filter((invoice) => invoice.number !== null)}
        customer={customer}
        editor={EDITOR}
        orgName="Vedneměsíčník, z. s."
        picking={picking}
        plans={[]}
        query=""
        today={today()}
      />,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/customers/c1/opakovani/nove'))
  assert.equal(response.status, 200)

  return await response.text()
}

describe('the invoice picker on a new rule', () => {
  it('opens over a page nobody can tab back into', async () => {
    let html = await startPageWith(true)

    assert.match(html, />Vybrat fakturu</)
    assert.match(html, /<div inert[\s>]/)
    assert.ok(
      !html.slice(html.indexOf('<main'), html.indexOf('</main>')).includes('role="dialog"'),
      'the picker is inside the page column the shell has just switched off',
    )
  })

  it('leaves the question behind it usable while it is shut', async () => {
    let html = await startPageWith(false)

    assert.doesNotMatch(html, /role="dialog"/)
    assert.doesNotMatch(html, /\sinert[\s>=]/)
  })
})
