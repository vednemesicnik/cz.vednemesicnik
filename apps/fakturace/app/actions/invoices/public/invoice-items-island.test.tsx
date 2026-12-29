import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createRouter } from 'remix/router'

import { createSeedSettings } from '../../../data/fixtures.server.ts'
import type { InvoiceFormValues, ItemFormValues } from '../../../domain/invoice-form.ts'
import { applyPickedCustomer, buildInvoiceDraft } from '../../../domain/invoice-form.ts'
import { previewInvoice, toIssuingParty } from '../../../domain/invoice.ts'
import { lineTotal, parseAmount, parseDecimal, readRounding } from '../../../domain/public/money.ts'
import type { ItemRow } from './invoice-items-island.tsx'
import { InvoiceItemsIsland } from './invoice-items-island.tsx'
import { roundingStep, totalsBlock } from './item-totals.ts'
import { renderPages } from '../../../test-middleware.server.ts'

/**
 * Two things about the block under the items table: that its figure is the document's, and
 * that its shape is the customer's.
 *
 * The figure is checked as a comparison rather than as `roundTotal(sum, rounding)` written
 * out twice, because restating the island's own expression would pass however wrong that
 * expression is. So the document side goes the whole way round — `buildInvoiceDraft` for
 * the draft, `previewInvoice` for the total — and the two paths meet only at the amount.
 * Nothing else catches this: a disagreement of up to fifty hellers is invisible until
 * somebody adds an invoice up by hand.
 *
 * The shape is checked against rendered markup, because that is where it lives — one line
 * of JSX deciding between three rows and one. Only the server render is driven; there is no
 * browser in this suite, so nothing here proves what happens as somebody types.
 */

const SETTINGS = createSeedSettings()

/** The seed issuer, frozen — nothing here depends on which supplier is on the sheet. */
const ISSUER = toIssuingParty(SETTINGS, null)

/** cs-CZ groups thousands with U+00A0 and sets it before the currency; spelled out so the
    expected strings below cannot be mistaken for ordinary spaces. */
const NO_BREAK_SPACE = ' '

function valuesOf(items: ItemFormValues[], rounding: string): InvoiceFormValues {
  return {
    customer: {
      city: 'Brno',
      identificationNumber: '12345678',
      name: 'Příkladná s. r. o.',
      street: 'Příkladná 5',
      taxNumber: '',
      zip: '000 05',
    },
    customerId: 'c3',
    delivery: 'email',
    deliveryEmail: 'ucetni@external.test',
    dueDate: '2026-08-11',
    dueDays: '14',
    issueDate: '2026-07-28',
    items,
    note: '',
    orderNumber: '',
    payment: 'bank',
    rounding,
  }
}

function row(quantity: string, unitPrice: string): ItemFormValues {
  return { description: 'Redakční práce', quantity, unit: 'h', unitPrice }
}

/** The sum the island reaches, from the strings still sitting in the fields. */
function typedSum(items: readonly ItemFormValues[]): number {
  return items.reduce(
    (sum, item) => sum + lineTotal(parseDecimal(item.quantity), parseAmount(item.unitPrice)),
    0,
  )
}

/** What the invoice would be stored with, from the same form values. */
function documentTotal(values: InvoiceFormValues): number {
  let draft = buildInvoiceDraft(values, SETTINGS)
  if (draft === null) assert.fail('the fixture must build a draft')

  return previewInvoice(draft, 'anna@vednemesicnik.test', ISSUER).total
}

function dueOnTheForm(values: InvoiceFormValues): number {
  return totalsBlock(typedSum(values.items), readRounding(values.rounding)).due
}

/**
 * The block as it comes off the server, label and figure alternating.
 *
 * Everything after *+ Položka* and before the hydration payload is the block, so the spans
 * in that stretch are its cells in order — which is what makes a flat array the honest
 * assertion here: it says how many rows there are as well as what is in them.
 */
async function blockUnderTable(
  rounding: string,
  items: ItemFormValues[],
): Promise<(string | undefined)[]> {
  let router = createRouter({ middleware: [renderPages()] })
  let rows = items.map((item, index) => ({ ...item, errors: {}, key: `row-${index}` }))

  router.get('/page', (context) =>
    context.render(<InvoiceItemsIsland rounding={rounding} rows={rows} units={['h']} />),
  )

  let response = await router.fetch(new Request('http://localhost/page'))
  assert.equal(response.status, 200)

  let html = await response.text()
  let start = html.indexOf('+ Položka')
  let block = html.slice(start, html.indexOf('<script', start))

  return [...block.matchAll(/<span[^>]*>([^<]*)<\/span>/g)].map((match) => match[1])
}

describe('the figure under the items table', () => {
  /*
   * Both directions for each rule, because rounding to the nearest step is where a
   * half-crown lands on the wrong side: 1 234,56 goes up to a crown and 1 234,44 goes
   * down, and only one of them is caught by a test that rounds up.
   */
  it('is the figure the document will carry, for every rounding a customer can be set to', () => {
    for (let rounding of ['crowns', 'tenths', 'none']) {
      for (let unitPrice of ['1234.56', '1234.44', '1234.00']) {
        let values = valuesOf([row('1', unitPrice)], rounding)

        assert.equal(
          dueOnTheForm(values),
          documentTotal(values),
          `${rounding} at ${unitPrice} disagrees`,
        )
      }
    }
  })

  /*
   * The lines round once each and the sum rounds once at the end. Rounding every line to
   * crowns instead would make this 900,00 — a difference of a crown that nobody could
   * find, because each row on its own would look right.
   */
  it('rounds the sum, not the lines', () => {
    let values = valuesOf([row('1', '3.33'), row('1', '3.33'), row('1', '3.33')], 'crowns')

    assert.equal(typedSum(values.items), 999)
    assert.equal(dueOnTheForm(values), 1000)
    assert.equal(documentTotal(values), 1000)
  })
})

describe('the shape of the block', () => {
  it('gives a customer who rounds all three rows', async () => {
    assert.deepEqual(await blockUnderTable('crowns', [row('1', '1234.56')]), [
      'Součet položek',
      `1${NO_BREAK_SPACE}234,56${NO_BREAK_SPACE}Kč`,
      'Zaokrouhlení',
      `+0,44${NO_BREAK_SPACE}Kč`,
      'K úhradě',
      `1${NO_BREAK_SPACE}235,00${NO_BREAK_SPACE}Kč`,
    ])
  })

  /*
   * The row that made this the design's decision rather than the code's: it is the only
   * place the form says the setting exists, so it stays for an invoice that came out even.
   */
  it('keeps Zaokrouhlení for a customer who rounds, even at nought', async () => {
    assert.deepEqual(await blockUnderTable('crowns', [row('1', '1234.00')]), [
      'Součet položek',
      `1${NO_BREAK_SPACE}234,00${NO_BREAK_SPACE}Kč`,
      'Zaokrouhlení',
      `0,00${NO_BREAK_SPACE}Kč`,
      'K úhradě',
      `1${NO_BREAK_SPACE}234,00${NO_BREAK_SPACE}Kč`,
    ])
  })

  /* Součet položek is what falls away, not K úhradě: the same figure twice reads as a
     mistake, and the row a person looks down for is the one they owe. */
  it('gives a customer who does not round the amount due alone', async () => {
    assert.deepEqual(await blockUnderTable('none', [row('1', '1234.56')]), [
      'K úhradě',
      `1${NO_BREAK_SPACE}234,56${NO_BREAK_SPACE}Kč`,
    ])
  })

  /*
   * The third shape reached the other way about: not a customer set to Nezaokrouhlovat, but
   * a rounding one swapped for the party that has no record to round by. The two halves of
   * the rule live in different files and this is where they meet.
   */
  it('falls to the amount due alone when the customer is swapped for the one-off party', async () => {
    let dropped = applyPickedCustomer(valuesOf([row('1', '1234.56')], 'crowns'), [])

    assert.deepEqual(await blockUnderTable(dropped.rounding, dropped.items), [
      'K úhradě',
      `1${NO_BREAK_SPACE}234,56${NO_BREAK_SPACE}Kč`,
    ])
  })

  /*
   * The point of keying the shape to the setting rather than to the figure. Were it the
   * figure, this block would gain and lose two rows as the price was typed, moving
   * "K úhradě" under the caret at the moment somebody is reading it.
   */
  it('does not change height while the figures move', async () => {
    let heights = []
    for (let unitPrice of ['1', '12', '123', '1234', '1234.5', '1234.56']) {
      heights.push((await blockUnderTable('crowns', [row('1', unitPrice)])).length)
    }

    assert.deepEqual(heights, [6, 6, 6, 6, 6, 6])
  })
})

describe('the Zaokrouhlení figure', () => {
  it('says which way the step went', () => {
    assert.equal(roundingStep(44), `+0,44${NO_BREAK_SPACE}Kč`)
    assert.equal(roundingStep(-44), `−0,44${NO_BREAK_SPACE}Kč`)
  })

  /* `+0,00` would claim a direction that is not there. */
  it('leaves nought unsigned', () => {
    assert.equal(roundingStep(0), `0,00${NO_BREAK_SPACE}Kč`)
  })

  it('is the difference the document derives the same way', () => {
    assert.deepEqual(totalsBlock(123456, 'crowns'), { due: 123500, items: 123456, step: 44 })
    assert.deepEqual(totalsBlock(123444, 'crowns'), { due: 123400, items: 123444, step: -44 })
    assert.deepEqual(totalsBlock(123456, 'tenths'), { due: 123460, items: 123456, step: 4 })
    assert.deepEqual(totalsBlock(123456, 'none'), { due: 123456, items: 123456, step: 0 })
  })
})

/**
 * `Chybový stav pole`, 19. 8. 2026: **hlasitost se řídí okamžikem.** While somebody is
 * typing the table stays quiet; once a save has been refused the same field takes the
 * ordinary frame and a sentence, so the table has one terminal shape for an error.
 *
 * Driven through the server render, which is what a refused save actually returns — the
 * island hydrates over this markup rather than producing a second copy of it.
 */
describe('a row that a refused save had something to say about', () => {
  /*
   * The rows themselves, not the whole document: the stylesheet in `<head>` carries the
   * `[data-loud]` selector whatever the rows say, so a search over the page would find
   * the mark on a table that never drew it.
   */
  async function tableFor(rows: ItemRow[]): Promise<string> {
    let html = await pageFor(rows)
    return html.slice(html.indexOf('<tbody>'), html.indexOf('</tbody>'))
  }

  async function pageFor(rows: ItemRow[]): Promise<string> {
    let router = createRouter({ middleware: [renderPages()] })

    router.get('/page', (context) =>
      context.render(<InvoiceItemsIsland rounding="none" rows={rows} units={['ks']} />),
    )

    let response = await router.fetch(new Request('http://localhost/page'))
    assert.equal(response.status, 200)

    return await response.text()
  }

  function rowWith(errors: ItemRow['errors'], overrides: Partial<ItemRow> = {}): ItemRow {
    return {
      description: 'Redakční práce',
      errors,
      key: 'row-0',
      quantity: '1',
      unit: 'ks',
      unitPrice: '500',
      ...overrides,
    }
  }

  it('draws the sentence on a line of its own, across the whole table', async () => {
    let html = await tableFor([
      rowWith({ description: 'Vyplňte popis položky.' }, { description: '' }),
    ])

    assert.match(html, /colspan="6"/, 'the sentence sits in a cell of its own width')
    assert.ok(html.includes('Popis: Vyplňte popis položky.'), 'the sentence never rendered')
  })

  /* The table's rule about its cells weighs more than the sentence's own block, so it stands in
     the layer under it. */
  it('leaves the cell of the sentence its own room underneath', async () => {
    let page = await pageFor([rowWith({ description: 'Vyplňte popis položky.' })])

    assert.match(page, /@layer defaults \{\s*\.\S+ \{\s*& td \{\s*padding: 3px 4px;\s*\}/)
    assert.equal(page.match(/padding: 3px 4px;/g)?.length, 1)
  })

  /* The prefix names the column for every sentence, without exception — which is why no
     message may open with its own column. An exception by string would be a map calling
     itself a rule (design, 19 Aug 2026). */
  it('names the column on every sentence', async () => {
    let html = await tableFor([rowWith({ unitPrice: 'Zadejte pouze číslo, bez měny.' })])

    assert.ok(html.includes('Cena za MJ: Zadejte pouze číslo, bez měny.'))
    assert.ok(!html.includes('Cena za MJ: Cena za MJ'), 'the sentence says its column twice')
  })

  it('marks the field itself, and points it at its sentence', async () => {
    let html = await tableFor([
      rowWith({ description: 'Vyplňte popis položky.' }, { description: '' }),
    ])

    assert.match(html, /data-loud/, 'the field is told off in a sentence and does not look it')
    assert.match(html, /aria-describedby="row-0-description-error"/)
    assert.match(html, /id="row-0-description-error"/)
  })

  it('leaves a row nobody has submitted alone', async () => {
    let html = await tableFor([rowWith({})])

    assert.ok(!html.includes('data-loud'), 'a row still being typed carries a frame')
    assert.ok(!html.includes('colspan="6"'), 'an empty subrow was drawn anyway')
  })

  /* Always, not only in error: the column has a heading and the row has none, so a
     borderless empty cell would say nothing about what belongs in it. */
  it('offers the description a placeholder in every state', async () => {
    for (let errors of [{}, { description: 'Vyplňte popis položky.' }]) {
      assert.match(await tableFor([rowWith(errors)]), /placeholder="Popis položky"/)
    }
  })
})

/**
 * The two shapes a table with nothing useful in it yet can take: no rows at all (`9c/6`), and
 * rows with the ghost row under them (`5a`).
 */
describe('the table before its next line', () => {
  async function islandFor(rounding: string, rows: ItemRow[]): Promise<string> {
    let router = createRouter({ middleware: [renderPages()] })

    router.get('/page', (context) =>
      context.render(<InvoiceItemsIsland rounding={rounding} rows={rows} units={['ks']} />),
    )

    let response = await router.fetch(new Request('http://localhost/page'))
    assert.equal(response.status, 200)

    let html = await response.text()
    /* The head carries the import map, a `<script>` of its own, so the island starts after it. */
    let start = html.indexOf('</head>')
    return html.slice(start, html.indexOf('<script', start))
  }

  function aRow(key: string): ItemRow {
    return { ...row('1', '500'), errors: {}, key }
  }

  /* Rounding or not: *K úhradě* is a claim about a document that cannot be issued yet. */
  it('draws the empty table with its own words and Součet položek alone', async () => {
    for (let rounding of ['crowns', 'none']) {
      let html = await islandFor(rounding, [])

      assert.ok(!html.includes('<table'), `${rounding}: an empty frame is drawn`)
      assert.ok(html.includes('Zatím žádná položka'))
      assert.ok(html.includes('Bez položky nejde fakturu vystavit.'))
      assert.match(html, /<button[^>]*value="add-item"[^>]*>\+ První položka<\/button>/)
      assert.ok(html.includes('Součet položek'))
      assert.ok(html.includes(`0,00${NO_BREAK_SPACE}Kč`))
      assert.ok(!html.includes('K úhradě'), `${rounding}: K úhradě stands under no line`)
      assert.ok(!html.includes('Zaokrouhlení'), `${rounding}: there is nothing to round`)
    }
  })

  it('ends a table with lines in the ghost row', async () => {
    let html = await islandFor('none', [aRow('row-0')])
    let ghost = html.slice(
      html.lastIndexOf('<tr', html.indexOf('name="item.new"')),
      html.indexOf('</tbody>'),
    )

    assert.match(html, /<input[^>]*name="item\.new"[^>]*placeholder="Přidat položku…"/)
    assert.ok(!ghost.includes('value='), 'the ghost row is controlled, and eats its first letter')
    assert.ok(!html.includes('+ První položka'))
  })

  it('offers × on the only row, since the empty table is the way back', async () => {
    let html = await islandFor('none', [aRow('row-0')])

    assert.match(html, /aria-label="Odebrat položku 1"/)
  })
})
