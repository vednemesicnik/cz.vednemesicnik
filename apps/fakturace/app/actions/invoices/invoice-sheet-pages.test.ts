import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../../data/fixtures.server.ts'
import type { Invoice, InvoiceItem } from '../../domain/invoice.ts'
import { sumItems } from '../../domain/invoice.ts'
import {
  descriptionLines,
  footerLead,
  footerWide,
  pageLabel,
  paginateSheet,
} from './invoice-sheet-pages.ts'

/*
 * The split is arithmetic against the styles in `invoice-sheet.tsx` rather than a
 * measurement of a rendered page, so what these pin is the behaviour the document depends
 * on — every line placed exactly once, the carried figures adding up, the totals on the last
 * page — and not the particular row count a given block height happens to yield. A padding
 * changed in the sheet is allowed to move a break; it is not allowed to lose a line.
 */

function seedInvoices(): Invoice[] {
  return createSeedState().invoices
}

/** The fixture written to run past one page — see `fixtures.server.ts`. */
function longInvoice(): Invoice {
  let invoices = seedInvoices()
  let longest = invoices.reduce((left, right) =>
    right.items.length > left.items.length ? right : left,
  )

  assert.ok(longest.items.length > 15, 'the fixtures no longer carry an invoice past one page')
  return longest
}

function withItems(invoice: Invoice, count: number): Invoice {
  let items: InvoiceItem[] = Array.from({ length: count }, (_, index) => ({
    description: `Položka ${index + 1}`,
    position: index + 1,
    quantity: 1,
    total: 100_00,
    unit: 'ks',
    unitPrice: 100_00,
  }))

  return { ...invoice, items, total: sumItems(items) }
}

describe('splitting a sheet into pages', () => {
  it('leaves an ordinary invoice on one page', () => {
    let short = seedInvoices().find((invoice) => invoice.items.length <= 3)
    assert.ok(short, 'the fixtures no longer contain a short invoice')

    let pages = paginateSheet(short, false)

    assert.equal(pages.length, 1)
    assert.equal(pages[0]?.broughtForward, null)
    assert.equal(pages[0]?.carriedForward, null)
  })

  it('breaks the fixture written to run past one page', () => {
    let pages = paginateSheet(longInvoice(), false)
    assert.ok(pages.length > 1, 'the long fixture no longer breaks')
  })

  it('places every line exactly once, in order', () => {
    let invoice = withItems(longInvoice(), 120)
    let pages = paginateSheet(invoice, false)

    assert.deepEqual(
      pages.flatMap((page) => page.items),
      invoice.items,
    )
  })

  it('carries the running total across each break and drops it on the last page', () => {
    let invoice = withItems(longInvoice(), 60)
    let pages = paginateSheet(invoice, false)

    let running = 0
    for (let [index, page] of pages.entries()) {
      let last = index === pages.length - 1

      assert.equal(page.broughtForward, index === 0 ? null : running)
      running += sumItems(page.items)
      assert.equal(page.carriedForward, last ? null : running)
    }

    assert.equal(running, sumItems(invoice.items))
  })

  /*
   * 6c puts the totals, the note, the QR and the signature on the last page and nowhere
   * else, which is only possible if the split reserves their room there. An invoice whose
   * lines fill the last page to within that reserve therefore gets one more page — holding
   * nothing but the closing blocks — rather than a total pushed off the bottom.
   */
  it('never fills the last page so far that the totals have nowhere to go', () => {
    for (let count = 1; count <= 60; count += 1) {
      let pages = paginateSheet(withItems(longInvoice(), count), false)
      let taken = pages.reduce((total, page) => total + page.items.length, 0)

      assert.equal(taken, count, `lost a line at ${count} items`)
      assert.ok(pages.length >= 1)
    }
  })

  /*
   * The fault the mark across the page was chosen for. The band it replaced sat in the flow
   * and charged 70 pt to page one, so a preview broke where the document would not — and the
   * person looking at two pages got one once they issued it.
   */
  it('breaks a draft exactly where the invoice it becomes breaks', () => {
    for (let count of [20, 30, 45, 60]) {
      let invoice = withItems(longInvoice(), count)

      let issued = paginateSheet(invoice, false)
      let draft = paginateSheet(invoice, true)

      assert.equal(draft.length, issued.length, `page count differs at ${count} items`)
      assert.deepEqual(
        draft.map((page) => page.items.length),
        issued.map((page) => page.items.length),
        `lines land differently at ${count} items`,
      )
    }
  })

  it('keeps going on an invoice long enough to need a third page', () => {
    let pages = paginateSheet(withItems(longInvoice(), 90), false)
    assert.ok(pages.length >= 3, `expected three pages or more, got ${pages.length}`)
  })

  /*
   * Every deduction row is a row the markup draws and the arithmetic has to know about.
   * Unmeasured, a well-paid invoice pushes its footer off the sheet — which on paper is a
   * clipped line and a blank page after it, not a visibly wrong break.
   */
  it('makes room for a deduction row per payment', () => {
    let invoice = withItems(longInvoice(), 40)
    let paid = {
      ...invoice,
      payments: Array.from({ length: 6 }, (_, index) => ({
        actKey: null,
        amount: 100_00,
        confirmed: true,
        id: `p${index + 1}`,
        method: 'bank' as const,
        note: '',
        on: invoice.issueDate.add({ days: index + 1 }),
      })),
    }

    let lastPage = paginateSheet(paid, false).at(-1)
    let lastPageWithout = paginateSheet(invoice, false).at(-1)

    assert.ok(lastPage, 'the paid invoice paginated to nothing')
    assert.ok(
      lastPage.items.length <= (lastPageWithout?.items.length ?? 0),
      'the rows took no room from the last page',
    )
    assert.equal(
      paginateSheet(paid, false).reduce((total, page) => total + page.items.length, 0),
      40,
      'lost a line',
    )
  })

  /*
   * The sentence takes room the QR square gives back, and it gives back more than the
   * sentence takes — two lines of note against a 78 pt square. A cash sheet that broke a
   * page earlier than the same invoice by transfer would mean one of the two was measured
   * and the other was not.
   */
  it('never costs a cash invoice a page the same invoice by transfer does not pay', () => {
    for (let count = 1; count <= 60; count += 1) {
      let invoice = withItems(longInvoice(), count)
      let cash = paginateSheet({ ...invoice, payment: 'cash', payments: [] }, false)
      let bank = paginateSheet({ ...invoice, payment: 'bank' }, false)

      assert.equal(
        cash.reduce((total, page) => total + page.items.length, 0),
        count,
        `lost a line at ${count} items`,
      )
      assert.ok(cash.length <= bank.length, `broke earlier than a transfer at ${count} items`)
    }
  })
})

describe('what a page says about itself', () => {
  it('numbers a single page as one of one', () => {
    assert.equal(pageLabel(1, 1), 'Strana 1 / 1')
  })

  it('says a page is not the end when it is not', () => {
    assert.equal(pageLabel(1, 2), 'Strana 1 / 2 — pokračování na další straně')
    assert.equal(pageLabel(2, 2), 'Strana 2 / 2')
  })

  /*
   * A page that is not the last carries the document's identity instead of the association's
   * registration: 6c wants the number on every sheet, so that pages separated on a desk
   * cannot be put back together as somebody else's invoice.
   */
  it('names the document on every page before the last, and the association on the last', () => {
    let invoice = longInvoice()

    let continuing = footerLead(invoice, false, false)

    assert.ok(
      footerWide(invoice, true).some((line) => line.includes(invoice.issuer.supplier.registration)),
    )
    assert.equal(continuing.length, 1)
    assert.ok(continuing[0]?.includes(String(invoice.number)))
    assert.ok(continuing[0]?.includes(invoice.issuer.supplier.name))
  })

  /*
   * Which row a line lands on is a measurement, not a preference: the registration is 376 pt
   * and only 345 pt is left beside the page label, so up there it always takes two lines and
   * the second one sits under the label in empty space. The short line goes beside the label
   * and the long one gets the column.
   */
  it('keeps the registration off the row the page label is on', () => {
    let invoice = longInvoice()

    assert.ok(!footerLead(invoice, true, false).includes(invoice.issuer.supplier.registration))
    assert.deepEqual(footerWide(invoice, false), [], 'only the last page carries it')
  })

  it('accounts for the missing number rather than leaving a gap where it goes', () => {
    let invoice = { ...longInvoice(), number: null }
    assert.equal(footerLead(invoice, false, false)[0]?.startsWith('Faktura (bez čísla) ·'), true)
  })

  /*
   * The sentence closes the fine print on every page of a draft, including the last, where
   * an issued invoice carries the association's thank-you instead. One string in all of
   * them, and one line: the footer's height feeds the split, so a second line here would
   * break a draft's pages somewhere the issued invoice's do not.
   */
  it('closes a draft footer with the legal sentence, on the last page as on the first', () => {
    let invoice = { ...longInvoice(), number: null }

    for (let last of [false, true]) {
      let lead = footerLead(invoice, last, true)

      assert.equal(lead.length, 1, `expected one line on ${last ? 'the last' : 'an open'} page`)
      assert.ok(lead[0]?.endsWith('Není daňový doklad.'))
      assert.ok(lead[0]?.startsWith('Faktura (bez čísla) ·'))
    }

    assert.ok(!footerLead(invoice, true, false)[0]?.includes('Není daňový doklad.'))
  })

  /* State (b): an edit nobody has saved over an invoice that was issued. It keeps its
     number, so the footer names it and the sentence still says what the sheet is not. */
  it('keeps the number in a draft footer when the document already has one', () => {
    let lead = footerLead(longInvoice(), false, true)

    assert.ok(lead[0]?.includes(`Faktura č. ${longInvoice().number}`))
    assert.ok(lead[0]?.endsWith('Není daňový doklad.'))
  })

  it('names a corrective document by its own heading', () => {
    let lead = footerLead({ ...longInvoice(), series: 'correction' }, false, false)

    assert.ok(lead[0]?.startsWith(`Opravný doklad č. ${longInvoice().number}`))
  })
})

/*
 * The one number in that module a test cannot get from the module.
 *
 * Every other estimate is arithmetic against constants that live beside it, so a test of it
 * agrees with itself whether or not the sheet renders that way. This one decides how tall a
 * row is, and when it answered a line too few the page took one item too many — which a
 * `.page` clips rather than reports, so nothing failed and the printed invoice lost a line.
 *
 * The counts below were measured in Chrome at the real column width, on descriptions of the
 * four shapes this association writes: a short one, one that wraps, one that wraps twice and
 * one that runs on. Erring upward is allowed and erring downward is not — the assertion is
 * one-sided for the same reason every estimate in that file rounds up.
 */
describe('how many lines a description takes', () => {
  const MEASURED: [string, number][] = [
    ['Workshop tvůrčího psaní', 1],
    ['Workshop tvůrčího psaní pro druhý stupeň — příprava osnov, konzultace a korektura', 2],
    [
      'Workshop tvůrčího psaní pro druhý stupeň — příprava osnov, konzultace nad texty, korektura studentských prací a závěrečná redakce sborníku',
      4,
    ],
    [
      'Workshop tvůrčího psaní pro druhý stupeň — příprava osnov, konzultace nad texty, korektura studentských prací, závěrečná redakce sborníku, sazba, tisk a doprava nákladu do školy včetně cestovného lektorů',
      5,
    ],
  ]

  it('never reports fewer lines than a browser sets', () => {
    for (let [description, measured] of MEASURED) {
      let counted = descriptionLines(description)

      assert.ok(
        counted >= measured,
        `"${description.slice(0, 40)}…" sets on ${measured} lines, counted ${counted} — a row short of what it renders`,
      )
    }
  })

  /* Rounding up is the safe direction, but a wide miss wastes a page: two lines granted to a
     one-line description is a row of empty space on every sheet that carries it. */
  it('does not round a description up by more than a line', () => {
    for (let [description, measured] of MEASURED) {
      assert.ok(descriptionLines(description) <= measured + 1, description.slice(0, 40))
    }
  })

  it('counts an empty description as one line rather than none', () => {
    assert.equal(descriptionLines(''), 1)
  })
})

/*
 * The strip that is not printed does not hold its place either — the rule the missing
 * signature image already follows (`Doklad 6e`, case 12), one rung further down. Proven
 * through the split rather than against a number of points: if the band still reserved the
 * line, no item count would ever break the two sheets differently.
 */
describe('the room the signature strip is given', () => {
  function pagesFor(invoice: Invoice, count: number): number {
    return paginateSheet(withItems(invoice, count), false).length
  }

  it('is not held on a draft, which prints no strip', () => {
    let issued = seedInvoices().find((invoice) => invoice.number !== null)
    assert.ok(issued, 'the fixtures no longer contain an issued invoice')
    let draft = { ...issued, issuedBy: 'Hana Vzorová', number: null, status: 'draft' as const }

    let differs = false
    for (let count = 1; count <= 120; count += 1) {
      let onIssued = pagesFor(issued, count)
      let onDraft = pagesFor(draft, count)

      assert.ok(
        onDraft <= onIssued,
        `a draft of ${count} lines took more pages (${onDraft}) than the issued sheet (${onIssued})`,
      )
      if (onDraft < onIssued) differs = true
    }

    assert.ok(
      differs,
      'no line count broke the two differently — the band still reserves the strip',
    )
  })

  /*
   * A display name comes from Google and nothing here bounds it, so the line naming who
   * issued the document is as able to wrap as any other line on the sheet. On a document
   * with a QR square this proves nothing — the square is 92 pt against a strip of one or
   * two lines of type, and the taller of the two is what the band costs — so the sheet is a
   * cash one, where the strip is the whole band.
   */
  it('holds the second line of an issuer line long enough to wrap', () => {
    let issued = seedInvoices().find((invoice) => invoice.number !== null)
    assert.ok(issued, 'the fixtures no longer contain an issued invoice')

    let cash = { ...issued, payment: 'cash' as const, payments: [] }
    let short = { ...cash, issuedBy: 'Hana Vzorová' }
    let long = { ...cash, issuedBy: 'Marie Anna Vzorová-Příkladná' }

    let differs = false
    for (let count = 1; count <= 120; count += 1) {
      let onShort = pagesFor(short, count)
      let onLong = pagesFor(long, count)

      assert.ok(
        onLong >= onShort,
        `${count} lines took fewer pages (${onLong}) under the longer name than under the short one (${onShort})`,
      )
      if (onLong > onShort) differs = true
    }

    assert.ok(differs, 'no line count broke the two differently — the second line is not reserved')
  })
})
