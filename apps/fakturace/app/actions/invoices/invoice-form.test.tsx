import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { createSeedSettings, createSeedState } from '../../data/fixtures.server.ts'
import { today } from '../../domain/dates.ts'
import { createEmptyFormValues, noErrors } from '../../domain/invoice-form.ts'
import { InvoiceFormPage } from './invoice-form.tsx'
import { renderPages } from '../../test-middleware.server.ts'

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

async function blankForm(): Promise<string> {
  let router = createRouter({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
    ],
  })

  router.get('/invoices/issued/new', (context) =>
    context.render(
      <InvoiceFormPage
        customers={createSeedState().customers}
        editor={EDITOR}
        errors={noErrors()}
        missing={[]}
        orderNumbers={[]}
        orgName="Vedneměsíčník, z. s."
        phase="opened"
        blockers={[]}
        units={[]}
        values={createEmptyFormValues(today(), createSeedSettings())}
      />,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/invoices/issued/new'))
  assert.equal(response.status, 200)

  return await response.text()
}

/**
 * The picker is a round trip, so the browser's own check stands between the click and the
 * server — and `Název / jméno` is `required`, empty, and the very field the pick fills.
 * Without the opt-out the control is dead on a blank invoice, which is where it is used
 * most, and nothing in the domain can catch that: the refusal happens before the request.
 */
describe('the picker on a blank invoice', () => {
  it('submits past the check that the empty required name would fail', async () => {
    let html = await blankForm()

    let picker = html.match(/<button[^>]*value="pick-customer"[^>]*>/)
    assert.ok(picker, 'the form no longer renders a pick-customer button')
    assert.match(picker[0], /formnovalidate/)

    let name = html.match(/<input[^>]*name="customer\.name"[^>]*>/)
    assert.ok(name, 'the form no longer renders the customer name field')
    assert.match(name[0], /required/, 'the opt-out above is only needed while this is required')
  })
})
