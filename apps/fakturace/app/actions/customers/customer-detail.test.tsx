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
import type { Customer } from '../../domain/customer.ts'
import type { Invoice, InvoicePayment } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { CustomerDetailPage } from './customer-detail.tsx'
import { renderPages } from '../../test-middleware.server.ts'

/**
 * The Splatnost column in the customer's table of invoices.
 *
 * `23 Obrazovka faktury` 7c extends the header's rule to here in as many words: *"Platí to
 * všude, kde vedle slova splatnost stojí hodnota téhle faktury"* — so the column carries
 * the sheet's expression, and `Při předání` joins the date and the concept's dash as a
 * third value of the same kind.
 *
 * The mark is the part worth pinning separately. `.num` is tabular figures and a nowrap;
 * `Při předání` is a word, so it takes neither (Tokeny 04), and the mark therefore belongs
 * to the value rather than to the column.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

function anInvoice(payment: InvoicePayment): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return { ...issued, payment }
}

async function pageFor(
  invoices: Invoice[],
  {
    customer: overrides = {},
    plans = [],
  }: { customer?: Partial<Customer>; plans?: RecurrencePlan[] } = {},
): Promise<string> {
  let seeded = createSeedState().customers[0]
  assert.ok(seeded, 'the fixtures no longer contain a customer')
  let customer = { ...seeded, ...overrides }

  let router = createRouter({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
    ],
  })

  router.get('/customers/c1', (context) =>
    context.render(
      <CustomerDetailPage
        averageDaysToPay={null}
        customer={customer}
        editor={EDITOR}
        invoices={invoices}
        orgName="Vedneměsíčník, z. s."
        plans={plans}
        summary={{
          customer,
          invoiceCount: invoices.length,
          invoicedThisYear: null,
          lastInvoiceCancelled: false,
          lastInvoiceOn: null,
          outstanding: 0,
          overdueDays: 0,
          reminders: 0,
        }}
        today={today()}
      />,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/customers/c1'))
  assert.equal(response.status, 200)

  return await response.text()
}

/** The Splatnost cell — fourth column, after Číslo, Částka and Vystaveno. */
function dueCell(html: string): string {
  let row = /<tbody>[\s\S]*?<tr[^>]*>([\s\S]*?)<\/tr>/.exec(html)?.[1]
  assert.ok(row, 'the table drew no invoice row')

  let cells = row.match(/<td[\s\S]*?<\/td>/g)
  assert.ok(cells && cells.length >= 4, 'the row lost a column this test counts on')

  return cells[3]!
}

describe('the Splatnost column on the customer card', () => {
  it('dates a transfer invoice, with the mark', async () => {
    let cell = dueCell(await pageFor([anInvoice('bank')]))

    assert.match(cell, /\d+\. \d+\. \d{4}/)
    assert.match(cell, /class="num"/)
  })

  for (let payment of ['cash', 'card'] as const) {
    it(`says Při předání when the money changes hands — ${payment}`, async () => {
      let cell = dueCell(await pageFor([anInvoice(payment)]))

      assert.match(cell, /Při předání/)
      assert.ok(!/\d+\. \d+\. \d{4}/.test(cell), 'the column still dates an invoice with no term')
    })
  }

  it('leaves the mark off a value that is a word, not a number', async () => {
    let cell = dueCell(await pageFor([anInvoice('cash')]))

    assert.ok(!cell.includes('class="num"'), '`Při předání` took the tabular figures and a nowrap')
  })
})

/**
 * A customer nobody has invoiced yet — `1b` (40 Odběratel) and `1t`.
 *
 * The empty history takes the table's place and offers the step this record allows, and the
 * recurrence band stands on history: without an invoice or a rule, the block makes its offer.
 */
describe('the history of a customer with no invoice', () => {
  function aPlan(): RecurrencePlan {
    let plan = createSeedState().recurrences[0]
    assert.ok(plan, 'the fixtures no longer contain a rule')
    return plan
  }

  it('offers the first invoice for this customer and, instead of the band, the first rule', async () => {
    let html = await pageFor([], { customer: { email: 'ucetni@external.test' } })

    assert.ok(html.includes('Tomuto odběrateli jste ještě nic nefakturovali'))
    assert.match(html, /href="[^"]*\/new\?customer=[^"]+"[^>]*>\s*Vystavit první fakturu/)
    assert.ok(html.includes('Nastavit opakování'))
    assert.ok(!html.includes('Opakované faktury'), 'the band repeats the offer the block makes')
    assert.ok(!html.includes('Chybí e‑mail'), 'a customer with an address was told it lacks one')
  })

  it('says once that a missing e-mail stops delivery, not issuing', async () => {
    let html = await pageFor([], { customer: { email: '' } })

    assert.ok(html.includes('Chybí e‑mail pro doručení faktur'))
    assert.ok(html.includes('Vystavení nebrání'))
  })

  it('offers to complete the address when the invoice could not be issued', async () => {
    let html = await pageFor([], { customer: { city: '', email: '', zip: '' } })

    // Czech binds the one-letter conjunction to the next word, so `\s` rather than a space.
    assert.match(html, /Až doplníte obec a\sPSČ, půjde vystavit první fakturu/)
    assert.ok(!html.includes('Vystavit první fakturu'), 'a button that cannot succeed is shown')
    assert.match(html, /href="\/customers\/[^"]+\/edit"[^>]*>\s*Doplnit údaje/)
    assert.ok(html.includes('Chybí i e‑mail'))
  })

  it('leaves the rule to the band once there is one', async () => {
    let html = await pageFor([], { customer: { email: 'ucetni@external.test' }, plans: [aPlan()] })

    assert.ok(html.includes('Opakované faktury'))
    assert.ok(!html.includes('Nastavit opakování'), 'a rule that exists was offered again')
    assert.ok(!html.includes('můžete opakování nastavit hned'))
  })

  it('offers an archived customer nothing', async () => {
    let html = await pageFor([], { customer: { archived: true, email: '' } })

    assert.ok(html.includes('Tomuto odběrateli jste ještě nic nefakturovali'))
    assert.ok(!html.includes('Vystavit první fakturu'))
    assert.ok(!html.includes('Nastavit opakování'))
    assert.ok(!html.includes('Chybí e‑mail'))
  })

  it('says the archive paused only the rules that were not ended', async () => {
    let ended = {
      ...aPlan(),
      ended: { at: Temporal.Instant.from('2026-07-30T10:24+02:00'), by: authorOf({ id: 'a1' }) },
    }

    let over = await pageFor([], { customer: { archived: true }, plans: [ended] })
    assert.ok(over.includes('Nová faktura se založit nedá, historie zůstává celá.'))
    assert.ok(!over.includes('Archivace pozastavila'))

    let both = await pageFor([], { customer: { archived: true }, plans: [ended, aPlan()] })
    assert.ok(both.includes('Archivace pozastavila 1 pravidlo'))
  })

  it('keeps the band and the table once there is history', async () => {
    let html = await pageFor([anInvoice('bank')])

    assert.ok(html.includes('Opakované faktury: žádné.'))
    assert.ok(html.includes('Faktury tomuto odběrateli'))
    assert.ok(!html.includes('nefakturovali'))
  })
})

/** What the overview says about the record itself — `1t` and `1b` (40 Odběratel). */
describe('the record on the overview', () => {
  it('names the missing address in the band, and what it blocks', async () => {
    let html = await pageFor([], { customer: { city: '', zip: '' } })

    assert.match(
      html,
      /<strong>Chybí obec a\sPSČ\.<\/strong> Bez celé adresy nejde tomuto odběrateli/,
    )
  })

  it('says a missing e-mail in words rather than a dash', async () => {
    let html = await pageFor([], { customer: { email: '' } })

    assert.match(html, />E‑mail<\/span><span><span[^>]*>nezadán<\/span>/)
  })
})
