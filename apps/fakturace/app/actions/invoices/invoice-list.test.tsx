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
import type { InvoiceFilter } from '../../ui/invoice-list-address.ts'
import { InvoiceListPage } from './invoice-list.tsx'
import type { FoundElsewhere } from './no-invoices-listed.tsx'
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
    elsewhere = null,
    filter = 'all',
    isSupplierReady = true,
    query = '',
    years = [today().year],
  }: {
    corrections?: Invoice[]
    editor?: typeof EDITOR
    elsewhere?: FoundElsewhere | null
    filter?: InvoiceFilter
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
        elsewhere={elsewhere}
        foundCount={invoices.length}
        invoices={invoices}
        isSupplierReady={isSupplierReady}
        pages={1}
        summary={{ paidCount: 0, paidMonth: null, paidTotal: 0, unpaidCount: 0, unpaidTotal: 0 }}
        today={today()}
        view={{ filter, page: 1, query, year: today().year }}
        years={years}
      />,
    ),
  )

  let response = await router.fetch(new Request('http://localhost/invoices'))
  assert.equal(response.status, 200)

  return await response.text()
}

/* A sign and nothing more: the note is written on the invoice's own page. */
describe('the internal note in the invoice table', () => {
  it('marks the number of a document that carries one, and says so out loud', async () => {
    let html = await pageFor([anInvoice({ internalNote: 'Volat Vzorové, platí až po komisi' })])

    assert.ok(html.includes('aria-label="má interní poznámku"'), 'the mark is announced')
    assert.ok(
      html.includes('title="Volat Vzorové, platí až po komisi"'),
      'and the note itself is the tooltip',
    )
  })

  it('marks nothing where there is no note', async () => {
    let html = await pageFor([anInvoice({ internalNote: '' })])

    assert.ok(!html.includes('aria-label="má interní poznámku"'), 'a sign for a note nobody wrote')
    assert.ok(!html.includes('title="Volat'))
  })

  it('is a sign rather than a control', async () => {
    let html = await pageFor([anInvoice({ internalNote: 'Volat Vzorové' })])
    let mark = html.slice(html.indexOf('aria-label="má interní poznámku"'))

    assert.ok(!html.includes('interní poznámku</'), 'a row offers to write the note')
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

describe('the due date in the list', () => {
  let past = today().subtract({ days: 12 })
  let owed = { payments: [], sentOn: past, status: 'sent' as const, writeOff: null }

  it('says it has passed while something is owed, whatever the state', async () => {
    let late = anInvoice({ ...owed, dueDate: past })

    assert.ok((await pageFor([late])).includes('po splatnosti'))
    assert.ok(!(await pageFor([{ ...late, dueDate: today() }])).includes(' po splatnosti'))
  })

  it('is a dash where the invoice waits for no money', async () => {
    let html = await pageFor([anInvoice({ ...owed, dueDate: past, status: 'cancelled' })])

    assert.ok(html.includes('>—<'))
    assert.ok(!html.includes(' po splatnosti'))
  })
})

describe('picking invoices', () => {
  it('is offered only where something is owed', async () => {
    let owed = anInvoice({ id: 'owed', payments: [], status: 'sent', writeOff: null })
    let cancelled = anInvoice({ id: 'cancelled', status: 'cancelled' })
    let html = await pageFor([owed, cancelled])

    assert.deepEqual(
      [...html.matchAll(/<input[^>]*type="checkbox"[^>]*>/g)].map(
        ([input]) => /value="([^"]*)"/.exec(input)?.[1],
      ),
      ['owed'],
    )
  })
})

describe('the years over the list', () => {
  let year = today().year

  it('are links that keep the filter and the search', async () => {
    let html = await pageFor([anInvoice()], {
      filter: 'unpaid',
      query: 'Vzorov',
      years: [year, year - 1],
    })
    let menu = /<details[^>]*data-filter-menu.*?<\/details>/s.exec(html)?.[0] ?? ''
    let [, href = ''] = new RegExp(`href="([^"]*)"[^>]*>(?:<[^>]+>)*${year - 1}<`).exec(menu) ?? []
    let parameters = new URL(href.replaceAll('&amp;', '&'), 'http://localhost').searchParams

    assert.equal(parameters.get('year'), String(year - 1))
    assert.equal(parameters.get('status'), 'unpaid')
    assert.equal(parameters.get('q'), 'Vzorov')
    assert.match(menu, new RegExp(`<summary.*Rok:.*${year}.*</summary>`, 's'))
  })

  it('are left out while there is one', async () => {
    assert.ok(!(await pageFor([anInvoice()])).includes('data-filter-menu'))
  })
})

describe('a list with no invoice to show', () => {
  let year = today().year

  /** The page's words with its non-breaking spaces as plain ones. */
  function wordsOf(html: string): string {
    return html.replaceAll('\u00a0', ' ')
  }

  it('offers the first invoice on a first run, and nothing to filter', async () => {
    let html = wordsOf(await pageFor([], { years: [] }))
    let empty = html.slice(html.indexOf('Zatím tu nejsou žádné faktury'))

    assert.match(empty, /href="[^"]*\/new"[^>]*>\s*Nová faktura/)
    assert.ok(!html.includes('Doplnit údaje'), 'the supplier is complete')
    assert.ok(!html.includes('type="search"'))
  })

  it('leads an administrator to the supplier’s missing details, and nobody else', async () => {
    let missing = { isSupplierReady: false, years: [] }

    assert.match(
      wordsOf(await pageFor([], missing)),
      /href="\/settings"[^>]*>\s*Doplnit údaje spolku/,
    )
    assert.doesNotMatch(await pageFor([], { ...missing, editor: MEMBER }), /href="\/settings"/)
  })

  it('says what the filter has none of, with the way to all of them', async () => {
    let html = wordsOf(await pageFor([], { filter: 'unpaid' }))

    assert.ok(html.includes(`V roce ${year} nejsou žádné nezaplacené faktury`))
    assert.ok(html.includes('Zobrazit všechny faktury'))
  })

  it('says where a search finds something, and leads there', async () => {
    let inYear = wordsOf(
      await pageFor([], { elsewhere: { count: 2, year }, filter: 'unpaid', query: 'Vzor' }),
    )
    assert.ok(inYear.includes('Mezi nezaplacenými fakturami se nic nenašlo'))
    assert.ok(inYear.includes(`V roce ${year} hledání odpovídají 2 faktury.`))
    assert.match(
      inYear,
      new RegExp(`href="[^"]*year=${year}&amp;q=Vzor"[^>]*>Zobrazit všechny výsledky`),
    )

    let inOther = wordsOf(await pageFor([], { elsewhere: { count: 1, year: 2025 }, query: 'Vzor' }))
    assert.ok(inOther.includes(`V roce ${year} se nic nenašlo`))
    assert.ok(inOther.includes('V roce 2025 hledání odpovídá 1 faktura.'))
    assert.match(inOther, /href="[^"]*year=2025&amp;q=Vzor"[^>]*>Zobrazit výsledky za rok 2025/)
  })

  it('gives the search up when it finds nothing anywhere', async () => {
    for (let filter of ['all', 'drafts'] as const) {
      let html = wordsOf(await pageFor([], { filter, query: 'Vzor' }))
      assert.ok(html.includes('Žádná faktura neodpovídá hledání'), filter)
      assert.ok(html.includes('Zrušit hledání</a>'), filter)
    }
  })
})
