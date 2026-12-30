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
import type { Invoice } from '../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import type { InvoiceListFilter } from './invoice-list.tsx'
import { InvoiceListPage } from './invoice-list.tsx'
import { renderPages } from '../../test-middleware.server.ts'

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

const MEMBER = { ...EDITOR, isAdministrator: false }

/** An issued invoice out of the fixtures — numbered, so it has a number cell to mark. */
function anInvoice(overrides: Partial<Invoice> = {}): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return { ...issued, ...overrides }
}

async function pageFor(
  invoices: Invoice[],
  {
    corrections = [],
    editor = EDITOR,
    filter = 'all',
    isSupplierReady = true,
    query = '',
    years = [today().year],
  }: {
    corrections?: Invoice[]
    editor?: typeof EDITOR
    filter?: InvoiceListFilter
    isSupplierReady?: boolean
    query?: string
    years?: number[]
  } = {},
): Promise<string> {
  let router = createRouter({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
    ],
  })

  router.get('/invoices', (context) =>
    context.render(
      <InvoiceListPage
        corrections={corrections}
        editor={editor}
        filter={filter}
        orgName="Vedneměsíčník, z. s."
        invoices={invoices}
        isSupplierReady={isSupplierReady}
        query={query}
        summary={{ paidCount: 0, paidMonth: null, paidTotal: 0, unpaidCount: 0, unpaidTotal: 0 }}
        today={today()}
        totalForYear={invoices.length}
        year={today().year}
        years={years}
      />,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/invoices'))
  assert.equal(response.status, 200)

  return await response.text()
}

/**
 * The mark that says a row's document carries an internal note.
 *
 * `3a`/`3d`, decided 13 Aug 2026, and it is the only thing on this screen that says a document
 * has something written on it that the document itself does not carry. What these pin is the
 * two halves of that: it appears exactly where a note is, and it stays a **sign** — a row has
 * nowhere to anchor the panel that edits one, so the way to change a note is the doklad.
 */
describe('the internal note in the invoice table', () => {
  it('marks the number of a document that carries one, and says so out loud', async () => {
    let html = await pageFor([anInvoice({ internalNote: 'Volat Vzorové, platí až po komisi' })])

    assert.ok(html.includes('aria-label="má interní poznámku"'), 'the mark is announced')
    assert.ok(
      html.includes('title="Interní poznámka: Volat Vzorové, platí až po komisi"'),
      'and the note itself is the tooltip',
    )
  })

  /*
   * A cell with nothing to say carries nothing: no icon and no tooltip. The mark follows the
   * note because the server draws the cell each time the note is written — a save reloads this
   * page, so there is no state a script would have to light up in an element kept in reserve.
   */
  it('marks nothing where there is no note', async () => {
    let html = await pageFor([anInvoice({ internalNote: '' })])

    assert.ok(!html.includes('aria-label="má interní poznámku"'), 'a sign for a note nobody wrote')
    assert.ok(!html.includes('title="Interní poznámka'))
  })

  /*
   * `Upravit interní poznámku` in a row's menu **edits the note where it stands**. Until
   * 13 Aug 2026 it was a link to the doklad — an item that promises an edit and delivers a
   * page — and the panel that replaces it anchors to that row's `⋯`.
   */
  it('edits the note from the row instead of sending anybody to the doklad', async () => {
    let html = await pageFor([anInvoice({ id: 'i-42', internalNote: '' })])
    let menu = html.slice(html.indexOf('Přidat interní poznámku') - 400)

    assert.ok(
      menu.includes('popovertarget="internal-note-i-42"'),
      'the item opens this row’s own panel',
    )
    assert.match(html, /id="internal-note-i-42" popover/)
    assert.ok(html.includes('name="internalNote"'), 'and the field is on the page, not a page away')
    assert.ok(html.includes('Faktura'), 'the panel says which row it belongs to')
  })

  /*
   * One panel posts to one address from two screens, so the address has to be told which one —
   * *„aby uložení ze seznamu neodneslo člověka na detail"*. Only a submission the browser makes
   * on its own ever reads this; the island reloads the region and never lands anywhere. The
   * filter travels with it, because a table that answers a save by forgetting what it was
   * showing is the same loss in another place.
   */
  it('tells the note’s route which screen it was written on', async () => {
    let html = await pageFor([anInvoice({ internalNote: '' })], {
      filter: 'unpaid',
      query: 'Vzorové',
    })
    let from = /name="from"[^>]*value="([^"]+)"/.exec(html)

    assert.ok(from, 'the panel carries no way back to the table')
    assert.ok(from[1]!.startsWith('/invoices/issued?'), 'and it is this section’s own address')
    assert.ok(from[1]!.includes('status=unpaid'), 'the filter did not travel with it')
  })

  /*
   * A sign, not a control. Anything clickable here would sit inside a row whose own actions are
   * the thing being clicked, and there is nowhere to hang the editing panel that would not
   * collide with them.
   */
  it('is a sign rather than a control', async () => {
    let html = await pageFor([anInvoice({ internalNote: 'Volat Vzorové' })])
    let mark = html.slice(html.indexOf('aria-label="má interní poznámku"'))

    assert.ok(!html.includes('popovertarget="internal-note"'), 'nothing on a row opens the panel')
    assert.ok(!/^[^<]*<\/(button|a)>/.test(mark), 'and the mark is not wrapped in a control')
  })
})

/* `03 Základ a vstupy` → *Čísla a peníze*: *„Haléře vždy"*. A list that rounded printed 8 401 Kč for a
   document that says 8 400,50 Kč. */
describe('an amount in the list', () => {
  it('keeps its hellers rather than rounding them away', async () => {
    let html = await pageFor([anInvoice({ total: 840_050 })])

    assert.match(html, /8\s400,50\sKč/u)
    assert.doesNotMatch(html, /8\s401\sKč/u)
  })
})

/* `7j`: a corrective document's row states its amount below zero, with U+2212 rather than the
   hyphen `Intl` writes. */
describe('a corrective document in the list', () => {
  it('states its amount below zero', async () => {
    let correction = anInvoice({
      corrects: { id: 'i1', number: '20260014' },
      number: 'ODD20260003',
      series: 'correction',
      total: -anInvoice().total,
    })

    let html = await pageFor([correction])

    let amount = formatAmountWithCurrency(-correction.total)

    assert.ok(html.includes(`\u2212${amount}`), 'the amount does not read as below zero')
    assert.ok(!html.includes(`-${amount}`), 'a hyphen stands for the minus')
  })
})

/*
 * `7j` and `7o`: the invoice keeps its own state, and while one of its corrective documents is
 * open the second line under the tag says where the money is still to move.
 */
describe('an invoice with an open corrective document', () => {
  let invoice = anInvoice({ id: 'i1', number: '20260014' })

  function aCorrection(overrides: Partial<Invoice>): Invoice {
    return anInvoice({
      corrects: { id: 'i1', number: '20260014' },
      id: 'c1',
      number: 'ODD20260003',
      payments: [],
      series: 'correction',
      status: 'sent',
      ...overrides,
    })
  }

  it('says vrátit while a decrease waits for its refund', async () => {
    let corrections = [aCorrection({ total: -450_00 })]

    let html = await pageFor([invoice], { corrections })

    assert.ok(html.includes(`vrátit ${formatAmountWithCurrency(450_00)} · ODD20260003`))
  })

  it('says doplatit while an increase is unpaid', async () => {
    let corrections = [aCorrection({ number: 'ODD20260004', payment: 'bank', total: 350_00 })]

    let html = await pageFor([invoice], { corrections })

    assert.ok(html.includes(`doplatit ${formatAmountWithCurrency(350_00)} · ODD20260004`))
  })

  it('says nothing about a cancelled one', async () => {
    let corrections = [aCorrection({ status: 'cancelled', total: -450_00 })]

    let html = await pageFor([invoice], { corrections })

    assert.ok(!html.includes('vrátit'))
  })
})

/**
 * A year with no invoice in it — `2a` (21 Vytvoření faktury) and, for a year that has
 * none while others do, `10c` (20 Seznam faktur - prázdno, mezní obsah a rok), case 3.
 *
 * Two cases the heading tells apart with no sentence under it: an installation that has never
 * had an invoice, and a year that has none while others do. Each gets its own way on, and
 * Nastavení is offered only while issuing would still be refused.
 */
describe('a year with no invoice', () => {
  let year = today().year

  it('on a first run, offers the first invoice and nothing that is already in order', async () => {
    let html = await pageFor([])

    let empty = html.slice(html.indexOf('>Zatím tu není žádná faktura<'), html.indexOf('</main>'))

    assert.ok(empty.startsWith('>Zatím tu není žádná faktura<'), 'the first run drew no heading')
    assert.match(empty, /href="[^"]*\/new"[^>]*>\s*Nová faktura/)
    assert.ok(
      !html.includes('Doplnit údaje'),
      'the supplier is complete, so there is nothing to fill in',
    )
    assert.ok(!html.includes('Vystavte první'), 'the sentence the heading replaced came back')
  })

  it('in a quiet year, leads to the nearest year that has invoices, the newer on a tie', async () => {
    let html = await pageFor([], { years: [year, year - 1, year - 3] })

    assert.ok(html.includes(`>Za rok ${year} tu není žádná faktura<`))
    assert.match(html, new RegExp(`href="[^"]*year=${year - 1}"[^>]*>\\s*Přejít na ${year - 1}`))

    let tie = await pageFor([], { years: [year + 1, year, year - 1] })
    assert.ok(tie.includes(`Přejít na ${year + 1}`))
  })

  it('adds Doplnit údaje dodavatele in either case while the supplier is incomplete', async () => {
    for (let years of [[year], [year, year - 1]]) {
      let html = await pageFor([], { isSupplierReady: false, years })

      assert.match(html, /href="\/settings"[^>]*>\s*Doplnit údaje dodavatele/)
    }
  })

  it('offers no way to Nastavení to somebody who may not open them', async () => {
    let html = await pageFor([], { editor: MEMBER, isSupplierReady: false })

    assert.ok(html.includes('Zatím tu není žádná faktura'))
    assert.doesNotMatch(html, /href="\/settings"/)
  })
})
