import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../../data/fixtures.server.ts'
import type { SignatureStore } from '../../data/signatures.server.ts'
import { formatDate } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { sumItems } from '../../domain/invoice.ts'
import { formatAmount } from '../../domain/public/money.ts'
import { renderInvoiceDocumentHtml, renderInvoiceSheetHtml } from './invoice-document.server.tsx'

/*
 * The document and the e-mail that carries it have to agree about the QR code, and the
 * only way to guarantee that is for both to read the same frozen fact off the invoice.
 *
 * They did not always. The render took the switch as an argument, which meant every caller
 * had to remember to pass it — and the recurrence scheduler, the one caller with no
 * settings in hand, did not. Standing-order invoices printed the code while a person's
 * obeyed the switch, and nothing failed. There is no argument any more, so the divergence
 * is not merely fixed but unavailable; these pin the behaviour that replaced it.
 */

/** For a document that carries no signature, or one whose image is gone. */
const NO_SIGNATURES: SignatureStore = {
  read: async () => null,
  store: async () => '',
  sweepSignatures: async () => {},
}

function anInvoice(qrOnInvoice: boolean): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  /*
   * No signature, since the QR is what is under test. Payments
   * cleared for a neighbouring reason — a settled invoice carries no code either (`9d`
   * case 6), and the fixture happens to be paid in full, so leaving them on would make
   * every test here pass or fail for the wrong reason.
   */
  return { ...issued, issuer: { ...issued.issuer, qrOnInvoice, signature: null }, payments: [] }
}

/** The invoice as a corrective document that lowers it — the change stored below zero. */
function aDecrease(invoice: Invoice): Invoice {
  return {
    ...invoice,
    items: invoice.items.map((item) => ({
      ...item,
      total: -item.total,
      unitPrice: -item.unitPrice,
    })),
    series: 'correction',
    total: -invoice.total,
  }
}

/** The code is embedded as a PNG data URI — see qr-code.server.ts. */
function hasQrCode(html: string): boolean {
  return html.includes('data:image/png;base64,')
}

describe('the QR code on the rendered document', () => {
  it('is there when the document was written with the switch on', async () => {
    assert.ok(hasQrCode(await renderInvoiceDocumentHtml(anInvoice(true), NO_SIGNATURES)))
  })

  it('is left out when the document was written with the switch off', async () => {
    assert.ok(!hasQrCode(await renderInvoiceDocumentHtml(anInvoice(false), NO_SIGNATURES)))
  })

  /*
   * Read off the document, not off `Settings` — so the same invoice renders the same way
   * whoever asks for it, and a switch flipped after issuing cannot change a filed PDF's
   * meaning while the covering e-mail still describes the old one.
   */
  it('reads the switch off the invoice rather than from anywhere else', async () => {
    let off = anInvoice(false)
    let on = { ...off, issuer: { ...off.issuer, qrOnInvoice: true } }

    assert.notEqual(
      hasQrCode(await renderInvoiceDocumentHtml(off, NO_SIGNATURES)),
      hasQrCode(await renderInvoiceDocumentHtml(on, NO_SIGNATURES)),
    )
  })
})

/*
 * The source scan in `app/ui/tokens.test.ts` cannot reach this: the document's colours are
 * assembled into an HTML string at render time. So the guarantee is checked on the output
 * instead — which is the honest place for it, since what matters is what the customer's
 * browser and the PDF converter receive.
 *
 * Both callers are checked, because the screen is where an app token is within reach. The
 * sheet hangs on that screen in an `<iframe>` and is one class name away from chrome that
 * reads `--color-*` all over; what keeps them apart is that the sheet is a second document
 * and no such property exists inside it.
 */
describe('the rendered document and the theme', () => {
  it('carries the document set and no route back into the theme', async () => {
    let html = await renderInvoiceDocumentHtml(anInvoice(true), NO_SIGNATURES)

    assert.ok(html.includes('--doc-bg'), 'the document set never reached the document')
    assert.equal(
      html.match(/var\(--color-[a-z0-9-]+\)/g),
      null,
      'a semantic token on a printed invoice would follow the app into dark',
    )
    assert.equal(
      html.match(/var\(--(?:charcoal|violet|rose|emerald|amber|azure)-\d+\)/g),
      null,
      'a primitive here resolves to nothing — the document is given --doc-* only',
    )
  })

  it('says the same of the sheet the preview screen frames', async () => {
    let html = await renderInvoiceSheetHtml({ invoice: anInvoice(true), qrCodeDataUrl: null })

    assert.ok(html.includes('--doc-bg'), 'the document set never reached the sheet')
    assert.equal(
      html.match(/var\(--color-[a-z0-9-]+\)/g),
      null,
      'an app token inside the frame resolves to nothing, so it must not be written there',
    )
  })

  /*
   * The mirror of `tokens.test.ts`'s "no app step in points": nothing on the paper is
   * measured in the screen's unit either. A pixel here is not wrong by a fraction — it is a
   * length that stopped belonging to the paper's set, and the one that existed came in that
   * way, as an app radius copied out of a drawing.
   *
   * Read off the rendered document rather than the source, because that is where a `pt` and
   * a `px` are finally the same kind of thing and can be counted together.
   */
  it('measures nothing in the screen unit', async () => {
    let html = await renderInvoiceSheetHtml({ invoice: anInvoice(true), qrCodeDataUrl: null })

    assert.equal(
      html.match(/[:\s][\d.]+px/g),
      null,
      'the sheet is set in points, and the converter is asked for nothing that is not',
    )
  })

  /* The desk, the shadow and the scale belong to the screen — a shadow written on the
     paper is a shadow in the PDF. */
  it('draws nothing of what surrounds it', async () => {
    let html = await renderInvoiceSheetHtml({ invoice: anInvoice(true), qrCodeDataUrl: null })

    assert.doesNotMatch(html, /box-shadow/)
    assert.doesNotMatch(html, /border-radius:\s*12px/)
  })

  it('pins itself light, so a dark browser cannot invert the paper', async () => {
    assert.match(
      await renderInvoiceDocumentHtml(anInvoice(true), NO_SIGNATURES),
      /color-scheme:\s*light/,
    )
  })
})

/*
 * The converter has no flexbox and no grid, so the sheet places everything with tables — and
 * the preview screen hangs that document in an `<iframe>`, whose contents are part of the
 * accessibility tree. Every table that only places things therefore says `role="presentation"`,
 * leaving the one that tabulates something to be the only one a reader walks into.
 *
 * Over every fixture rather than one, because which tables a sheet draws depends on what is
 * on it: the payment band is absent from a corrective document, the totals step appears only
 * with rounding or a payment, and a two-page invoice repeats the items table per page.
 */
describe('the tables the sheet places things with', () => {
  it('announce themselves as layout, leaving only the items table a table', async () => {
    for (let invoice of createSeedState().invoices) {
      let html = await renderInvoiceDocumentHtml(invoice, NO_SIGNATURES)
      let tables = html.match(/<table.*?>/gs) ?? []
      let announced = tables.filter((table) => !table.includes('role="presentation"'))

      assert.ok(tables.length > 1, `${invoice.id} places nothing with a table any more`)
      assert.ok(
        announced.every((table) => table.includes('class="items"')),
        `${invoice.id} announces a table that only places things`,
      )
      assert.ok(announced.length > 0, `${invoice.id} lost the items table's semantics`)
    }
  })
})

/*
 * `27 Doklad - mezní stavy` 9d's eighth case, and the one the document is asked for by name in `26 Storno a odpis faktury` 9h: a cancelled invoice is not deleted and not renumbered, so the paper has to
 * carry the marking instead. What these pin is that the marking is there, that it is on
 * every sheet, and that nothing it marks was taken away — the number and the total are the
 * reason the document is kept at all.
 */
function aCancelledInvoice(): Invoice {
  let cancelled = createSeedState().invoices.find((invoice) => invoice.status === 'cancelled')
  assert.ok(cancelled, 'the fixtures no longer contain a cancelled invoice')

  return cancelled
}

/** The mark, wherever on the sheet it landed. */
function stampCount(html: string): number {
  return html.match(/class="document-mark"/g)?.length ?? 0
}

/** A draft as it is stored: no number, and nothing announcing it to the render. */
function aDraft(): Invoice {
  let draft = createSeedState().invoices.find((invoice) => invoice.status === 'draft')
  assert.ok(draft, 'the fixtures no longer contain a stored draft')

  return { ...draft, issuer: { ...draft.issuer, signature: null } }
}

/** Enough lines to run the document past one page. */
function withManyItems(invoice: Invoice): Invoice {
  let items = Array.from({ length: 40 }, (_, index) => ({
    description: `Položka ${index + 1}`,
    position: index + 1,
    quantity: 1,
    total: 100_00,
    unit: 'ks',
    unitPrice: 100_00,
  }))

  return { ...invoice, items, total: sumItems(items) }
}

/** Everything the two marks share — the shape 9d calls one component. */
function markGeometry(html: string): string[] {
  let style = html.match(/<span style="([^"]*)">(?:KONCEPT|STORNO)<\/span>/)?.[1] ?? ''

  return style.split('; ').filter((rule) => !rule.startsWith('opacity'))
}

/** The one thing that is not shared. */
function markOpacity(html: string): string | undefined {
  return html.match(/opacity: ([\d.]+)[^"]*">(?:KONCEPT|STORNO)</)?.[1]
}

/** Blocks drawing `--doc-panel`, which a marked sheet has none of. */
function fillCount(html: string): number {
  return html.match(/var\(--doc-panel\)/g)?.length ?? 0
}

/** Every opacity the document sets, so a faded column cannot come back unnoticed. */
function opacities(html: string): string[] {
  return html.match(/opacity: [\d.]+/g) ?? []
}

describe('the storno stamp', () => {
  it('marks a cancelled document', async () => {
    let html = await renderInvoiceSheetHtml({
      invoice: aCancelledInvoice(),
      qrCodeDataUrl: null,
    })

    assert.equal(stampCount(html), 1)
    assert.match(html, /STORNO/)
  })

  it('is absent from a document that still stands', async () => {
    let html = await renderInvoiceSheetHtml({ invoice: anInvoice(true), qrCodeDataUrl: null })

    assert.equal(stampCount(html), 0)
  })

  /* A sheet that leaves the pile on its own has to say what it is — the same argument that
     puts the invoice's number in the footer of every page but the last. */
  it('is on every page of a cancelled invoice that runs long', async () => {
    let html = await renderInvoiceSheetHtml({
      invoice: withManyItems(aCancelledInvoice()),
      qrCodeDataUrl: null,
    })

    let pages = html.match(/class="page"/g)?.length ?? 0
    assert.ok(pages > 1, 'the invoice under test no longer runs past one page')
    assert.equal(stampCount(html), pages)
  })

  it('says since when, and leaves the figures it marks readable', async () => {
    let cancelled = aCancelledInvoice()
    assert.ok(cancelled.cancelledOn !== null, 'a cancelled invoice without a date of it')

    let html = await renderInvoiceSheetHtml({ invoice: cancelled, qrCodeDataUrl: null })

    assert.ok(html.includes(`Stornováno ${formatDate(cancelled.cancelledOn)}`))
    assert.ok(html.includes(cancelled.number!), 'the number is what the document is kept for')
    assert.ok(html.includes(formatAmount(cancelled.total)))
  })
})

/*
 * `27 Doklad - mezní stavy` 9d: *"8 · Storno a 11 · Koncept kreslí jedna komponenta se dvěma argumenty —
 * slovem a krytím."* These hold the two arguments apart from everything else about the mark,
 * because the moment they drift the sheet has two shapes for one claim again.
 */
describe('the mark across the page', () => {
  it('draws a draft and a cancelled document from one shape, differing in word and strength', async () => {
    let draftHtml = await renderInvoiceSheetHtml({
      invoice: aDraft(),
      qrCodeDataUrl: null,
    })
    let cancelledHtml = await renderInvoiceSheetHtml({
      invoice: aCancelledInvoice(),
      qrCodeDataUrl: null,
    })

    assert.equal(stampCount(draftHtml), 1)
    assert.equal(stampCount(cancelledHtml), 1)
    assert.match(draftHtml, /KONCEPT/)
    assert.match(cancelledHtml, /STORNO/)

    assert.deepEqual(markGeometry(draftHtml), markGeometry(cancelledHtml))
    assert.equal(markOpacity(draftHtml), '0.14')
    assert.equal(markOpacity(cancelledHtml), '0.4')
  })

  /* The word is the mark's and nothing else's — where the number would be, the sheet says
     `(bez čísla)`, so one absence has one form. The `<style>` block is dropped first: the
     token set's own comments travel with it into the document, and they are source rather
     than anything the sheet says. */
  it('says KONCEPT once per page, in the mark, and nowhere else on the sheet', async () => {
    let html = await renderInvoiceSheetHtml({
      invoice: withManyItems(aDraft()),
      qrCodeDataUrl: null,
    })
    let body = html.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '')

    let pages = body.match(/class="page"/g)?.length ?? 0
    assert.ok(pages > 1, 'the draft under test no longer runs past one page')
    assert.equal(body.match(/KONCEPT/g)?.length, pages, 'KONCEPT stands somewhere but the mark')
    assert.ok(body.includes('(bez čísla)'))
  })

  it('is on every page of a draft that runs long', async () => {
    let html = await renderInvoiceSheetHtml({
      invoice: withManyItems(aDraft()),
      qrCodeDataUrl: null,
    })

    let pages = html.match(/class="page"/g)?.length ?? 0
    assert.ok(pages > 1, 'the draft under test no longer runs past one page')
    assert.equal(stampCount(html), pages)
  })

  /* 11: *"Značený list má jediný podklad — papír."* A filled block would cut the mark's
     stroke and hand it back further along, which reads as a printing fault. */
  it('leaves a marked sheet one ground, and an issued one its payment panel', async () => {
    let marked = await renderInvoiceSheetHtml({ invoice: aDraft(), qrCodeDataUrl: null })
    let issued = await renderInvoiceSheetHtml({ invoice: anInvoice(true), qrCodeDataUrl: null })

    assert.equal(fillCount(marked), 0)
    assert.ok(fillCount(issued) > 0, 'the payment panel lost the fill it keeps when unmarked')
  })

  /* The fade under `STORNO` composed a digit crossing the stroke to 1,54 : 1 and dissolved
     it. The mark goes under the type instead, so the column keeps its ink. */
  it('sets nothing but the mark itself at less than full ink', async () => {
    let cancelled = await renderInvoiceSheetHtml({
      invoice: aCancelledInvoice(),
      qrCodeDataUrl: null,
    })
    let draft = await renderInvoiceSheetHtml({ invoice: aDraft(), qrCodeDataUrl: null })

    assert.deepEqual(opacities(cancelled), ['opacity: 0.4'])
    assert.deepEqual(opacities(draft), ['opacity: 0.14'])
  })
})

describe('the QR code and the way the invoice is paid', () => {
  /*
   * `9d`, case 10: there is nothing to scan when the money changes hands at the counter,
   * and a code that paid into the account on an invoice settled in cash is worse than no
   * code at all. The switch is not involved — this one is a fact about the payment.
   */
  for (let payment of ['cash', 'card'] as const) {
    it(`is left out on an invoice paid ${payment}, switch or no switch`, async () => {
      let invoice = { ...anInvoice(true), payment }

      assert.ok(!hasQrCode(await renderInvoiceDocumentHtml(invoice, NO_SIGNATURES)))
    })
  }

  it('prints the method the invoice carries rather than a constant', async () => {
    let html = await renderInvoiceSheetHtml({
      invoice: { ...anInvoice(true), payment: 'cash' },
      qrCodeDataUrl: null,
    })

    assert.ok(html.includes('Hotově'), 'the sheet does not name the payment method')
    assert.ok(!html.includes('Převodem'), 'the sheet still claims a transfer')
  })

  // A term nobody waits out — the row says when instead of going, so the panel keeps
  // its shape whatever the method.
  it('says when a cash invoice is due rather than giving a date', async () => {
    let invoice = { ...anInvoice(true), payment: 'cash' as const }
    let html = await renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null })

    assert.ok(html.includes('Při předání'))
    assert.ok(!html.includes(formatDate(invoice.dueDate)))
  })

  /*
   * The one above passes on a sheet that fits a page, because the continuation header is the
   * second place the same field is written and a one-page invoice never draws it. Two pages
   * are what let a document contradict itself.
   */
  it('says the same thing on the second page as on the first', async () => {
    let invoice = withManyItems({ ...anInvoice(true), payment: 'cash' as const })
    let html = await renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null })
    let pages = html.match(/class="page"/g)?.length ?? 0

    assert.ok(pages > 1, 'the invoice under test no longer runs past one page')
    assert.ok(!html.includes(formatDate(invoice.dueDate)), 'a page gave a date after all')
    /* The field is carried, not dropped: agreeing by leaving splatnost off the second page
       would satisfy the line above and be the branching this fix exists to avoid. */
    assert.ok(html.includes('splatnost Při předání'), 'the header let the field go instead')
  })
})

describe('the sentence that stands where the QR code would be', () => {
  it('says how the amount is settled, and in which form', async () => {
    let html = await renderInvoiceSheetHtml({
      invoice: { ...anInvoice(true), payment: 'cash', payments: [] },
      qrCodeDataUrl: null,
    })

    assert.ok(html.includes('se platí'), 'the sentence does not name the moment')
    assert.ok(html.includes('v hotovosti při předání.'), 'the sentence does not name the method')
  })

  /*
   * The sheet says how the money moves and stops there. Why it carries no code is our own
   * reasoning about a block the reader never saw, and a document that argues with itself
   * about a missing square reads as a document unsure of itself.
   */
  it('does not argue about the code it is missing', async () => {
    let html = await renderInvoiceSheetHtml({
      invoice: { ...anInvoice(true), payment: 'cash', payments: [] },
      qrCodeDataUrl: null,
    })

    assert.ok(!html.includes('nenese QR kód'), 'the sheet explains its own absence')
    assert.ok(!html.includes('platí se na místě'))
  })

  it('is not on a sheet whose money travels', async () => {
    let html = await renderInvoiceSheetHtml({ invoice: anInvoice(true), qrCodeDataUrl: null })

    assert.ok(!html.includes('při předání'))
    assert.ok(html.includes('QR platba'), 'a transfer lost the block it is paid from')
  })
})

/*
 * `9d` case 6. What stands under the rule is what is still owed, so an invoice with money
 * against it stops asking for the whole amount — and every deduction that got it there is
 * on the page, because a figure nobody can arrive at is a figure the customer has to ring
 * up about.
 */
describe('the totals stack when money has arrived', () => {
  function paidInvoice(amounts: number[], confirmed = true): Invoice {
    let invoice = anInvoice(true)

    return {
      ...invoice,
      payments: amounts.map((amount, index) => ({
        actKey: null,
        amount,
        confirmed,
        id: `p${index + 1}`,
        method: 'bank' as const,
        note: '',
        on: invoice.issueDate.add({ days: index + 1 }),
      })),
    }
  }

  it('asks for the whole amount while nothing has arrived', async () => {
    let invoice = { ...anInvoice(true), payments: [] }
    let html = await renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null })

    assert.ok(html.includes('Celkem k úhradě'))
    assert.ok(!html.includes('Zbývá k úhradě'))
    assert.ok(!html.includes('Uhrazeno'), 'a deduction row with nothing to deduct')
  })

  it('asks for the remainder once anything has, and shows how it got there', async () => {
    let invoice = paidInvoice([1000_00])
    let html = await renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null })

    assert.ok(html.includes('Zbývá k úhradě'))
    assert.ok(!html.includes('Celkem k úhradě'), 'a part-paid invoice still says Celkem')
    assert.ok(html.includes('Součet položek'), 'the deduction has nothing to deduct from')
    assert.ok(html.includes(`Uhrazeno ${formatDate(invoice.payments[0]!.on)}`))
    assert.ok(html.includes(formatAmount(invoice.total - 1000_00)), 'the remainder is not drawn')
  })

  /* One row each, with its own date: two payments from two days have no single date. */
  it('draws a row for every payment', async () => {
    let invoice = paidInvoice([500_00, 300_00])
    let html = await renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null })

    assert.equal(html.match(/Uhrazeno /g)?.length, 2)
    for (let payment of invoice.payments) {
      assert.ok(html.includes(`Uhrazeno ${formatDate(payment.on)}`))
    }
  })

  /* Money nobody has accepted settles nothing, so it must not appear to. */
  it('leaves an unconfirmed payment off the paper', async () => {
    let invoice = paidInvoice([1000_00], false)
    let html = await renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null })

    assert.ok(html.includes('Celkem k úhradě'))
    assert.ok(!html.includes('Uhrazeno'))
    assert.ok(html.includes(formatAmount(invoice.total)), 'the full amount stopped being asked')
  })

  /*
   * `9d` case 6 — the code goes with the debt. Scanned off a settled invoice it would
   * collect the amount a second time, which is the one thing worse than no code at all.
   */
  it('takes the code away once nothing is left to pay', async () => {
    let html = await renderInvoiceDocumentHtml(paidInvoice([anInvoice(true).total]), NO_SIGNATURES)

    assert.ok(!hasQrCode(html), 'a settled invoice can still be scanned')
    assert.ok(!html.includes('QR platba'), 'the block kept its label')
  })

  it('says nothing is left rather than printing a negative', async () => {
    let invoice = paidInvoice([anInvoice(true).total + 500_00])
    let html = await renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null })

    assert.ok(html.includes('Zbývá k úhradě'))
    assert.ok(html.includes('0,00'))
    assert.ok(!html.includes('−0,00'))
  })
})

/*
 * The square stands in for a code that is coming, so it belongs to a draft and to nothing
 * else. On a document that will never carry one — cash, card, a corrective document, or the
 * `9a` switch off — the block goes entirely, label and all: left in, a filed PDF promises
 * the reader something no reprint will ever bring.
 */
describe('the square that stands in for the code', () => {
  it('is on a draft that will carry one', async () => {
    let html = await renderInvoiceSheetHtml({ invoice: aDraft(), qrCodeDataUrl: null })

    assert.ok(html.includes('QR platba'))
    assert.ok(html.includes('Doplní se při'))
  })

  for (let [what, invoice] of [
    ['the switch was off when it was written', () => anInvoice(false)],
    ['it is paid at the counter', () => ({ ...anInvoice(true), payment: 'cash' as const })],
    ['nothing is being asked for', () => aDecrease(anInvoice(true))],
    [
      'a draft will never carry one',
      () => ({ ...aDraft(), issuer: { ...aDraft().issuer, qrOnInvoice: false } }),
    ],
  ] as const) {
    it(`is left out when ${what}`, async () => {
      let html = await renderInvoiceSheetHtml({ invoice: invoice(), qrCodeDataUrl: null })

      assert.ok(!html.includes('QR platba'), 'the sheet keeps the label of a block it lost')
      assert.ok(!html.includes('Doplní se při'), 'the sheet keeps the empty square')
    })
  }
})

/*
 * A corrective document keeps the panel and drops every cell a payer reads from (`25 Opravný doklad` 7j). Each absence is checked against an ordinary invoice that prints the cell, so a
 * renamed label fails here instead of passing as an absence.
 */
describe('the panel on a corrective document', () => {
  it('keeps the issue date and the method, and nothing a payer reads from', async () => {
    let invoice = anInvoice(true)
    let ordinary = await renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null })
    let correction = await renderInvoiceSheetHtml({
      invoice: aDecrease(invoice),
      qrCodeDataUrl: null,
    })

    for (let cell of ['Číslo účtu:', 'IBAN:', 'Variabilní symbol:', 'Datum splatnosti:']) {
      assert.ok(ordinary.includes(cell), `the ordinary sheet lost ${cell}`)
      assert.ok(!correction.includes(cell), `the corrective sheet prints ${cell}`)
    }
    for (let cell of ['Datum vystavení:', 'Způsob úhrady:']) {
      assert.ok(correction.includes(cell), `the corrective sheet lost ${cell}`)
    }
  })

  it('prints the order number the corrected invoice carried', async () => {
    let html = await renderInvoiceSheetHtml({
      invoice: aDecrease({ ...anInvoice(true), orderNumber: 'OBJ-2026-7' }),
      qrCodeDataUrl: null,
    })

    assert.ok(html.includes('Číslo objednávky:'))
    assert.ok(html.includes('OBJ-2026-7'))
  })
})

/*
 * The rest of the sheet keeps the invoice's shape and changes its words and signs (`25 Opravný doklad` 7j, `27 Doklad - mezní stavy` 9d case 7) — so nothing on it reads as a request to pay.
 */
describe('a corrective document as a document of its own', () => {
  function aCorrection(overrides: Partial<Invoice> = {}): Invoice {
    return {
      ...aDecrease(anInvoice(true)),
      corrects: { id: 'i1', number: '20260014' },
      number: 'ODD20260003',
      ...overrides,
    }
  }

  async function sheetOf(invoice: Invoice): Promise<string> {
    return renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null })
  }

  it('is headed Opravný doklad and names the invoice it corrects by number', async () => {
    let html = await sheetOf(aCorrection())

    assert.ok(html.includes('<title>Opravný doklad ODD20260003</title>'))
    assert.ok(html.includes('Opravný doklad'))
    assert.ok(!/>\s*Faktura\s*</.test(html), 'the heading still says Faktura')
    assert.ok(html.includes('K faktuře:'))
    assert.ok(html.includes('20260014'))
    assert.ok(!html.includes('Důvod opravy'))
  })

  it('states its amounts below zero under Celkem k dobru', async () => {
    let invoice = aCorrection()
    let html = await sheetOf(invoice)
    let amount = `\u2212${formatAmount(-invoice.total)}`

    assert.ok(html.includes('Celkem k dobru'))
    assert.ok(!html.includes('Celkem k úhradě') && !html.includes('Zbývá k úhradě'))
    assert.ok(html.split(amount).length - 1 >= 3, 'the unit price, the line and the total')
  })
})

/*
 * `7o`: an increase is the invoice's sheet with the corrective heading — the two-column panel,
 * the variable symbol of the invoice it corrects, a due date, *Celkem k úhradě* over what is left
 * and no minus anywhere.
 */
describe('a corrective document that raises the invoice', () => {
  function anIncrease(overrides: Partial<Invoice> = {}): Invoice {
    let invoice = anInvoice(true)

    return {
      ...invoice,
      corrects: { id: 'i1', number: '20260014' },
      number: 'ODD20260004',
      payment: 'bank',
      series: 'correction',
      ...overrides,
    }
  }

  it('prints the payer’s panel with the corrected invoice as the symbol', async () => {
    let html = await renderInvoiceSheetHtml({ invoice: anIncrease(), qrCodeDataUrl: null })

    for (let cell of ['Číslo účtu:', 'Variabilní symbol:', 'Datum splatnosti:', 'K faktuře:']) {
      assert.ok(html.includes(cell), `the increase lost ${cell}`)
    }
    assert.match(html, /Variabilní symbol:<\/td><td[^>]*><b>20260014<\/b>/)
    assert.ok(html.includes('Celkem k úhradě'))
    assert.ok(!html.includes('\u2212'), 'an amount on the increase carries a minus')
  })

  it('states what is left once part of it is paid', async () => {
    let increase = anIncrease()
    let paid = {
      ...increase,
      payments: [
        {
          actKey: null,
          amount: 1000_00,
          confirmed: true,
          id: 'p1',
          method: 'bank' as const,
          note: '',
          on: increase.issueDate,
        },
      ],
    }

    let html = await renderInvoiceSheetHtml({ invoice: paid, qrCodeDataUrl: null })

    assert.ok(html.includes('Zbývá k úhradě'))
    assert.ok(html.includes(formatAmount(increase.total - 1000_00)))
  })
})

/*
 * The foot reads prose on the left and money on the right, so the issuer opens the band and the
 * code closes it — the code is a shortcut to paying the total above it rather than a second
 * listing of the bank details (`27 Doklad` 6e). Order is the one thing every other assertion
 * here is blind to: they all ask whether a string is present, and two cells can trade places
 * without any of them noticing.
 */
describe('which side of the foot each block takes', () => {
  it('opens the band with the issuer and closes it with the code', async () => {
    let html = await renderInvoiceSheetHtml({ invoice: anInvoice(true), qrCodeDataUrl: null })
    let issuer = html.lastIndexOf('Vystavila:')
    let code = html.lastIndexOf('QR platba')

    /* Both have to be found before their order means anything: a missing string is −1, which
       is below every real index and would make the comparison below pass on a band that lost
       one of the two blocks. */
    assert.ok(issuer !== -1 && code !== -1, 'the band lost a block this is about the order of')
    assert.ok(issuer < code, 'the code took the left of the band and pushed the issuer out')
  })

  it('leaves the issuer where it stands when no code is coming', async () => {
    let invoice = { ...anInvoice(true), payment: 'cash' as const }
    let html = await renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null })

    assert.ok(html.includes('Vystavila:'), 'the band followed the block that left it')
    assert.ok(!html.includes('QR platba'))
  })
})

/*
 * `27 Doklad` 6e sets the uploaded signature in a box 18 mm tall and 55 mm wide, the ratio
 * kept and never enlarged past the file's own resolution. The sheet used to bound it at
 * 60 × 120 pt — too tall in one direction and too narrow in the other, which is why nobody
 * saw it: the ratio holds either way, so the image never looked wrong, it was simply held
 * inside a box the drawing had not asked for.
 */
describe('the box the signature is set in', () => {
  /*
   * The millimetres written out rather than read off `SIGNATURE_BOX_PT`: the markup sets the
   * image from that constant and `signBandPt` reserves the band from it, so an assertion
   * against it would move whenever it did and pin nothing. What is under test is the
   * conversion — that the shared number is still the drawing's box.
   */
  it('is the 18 × 55 mm the drawing gives it', async () => {
    let invoice = anInvoice(true)
    let signed = {
      ...invoice,
      issuer: { ...invoice.issuer, signature: { fileName: 'podpis.png', key: 'abc123' } },
    }

    let html = await renderInvoiceSheetHtml({ invoice: signed, qrCodeDataUrl: null })
    let signature = /<img[^>]*alt="Podpis"[^>]*>/.exec(html)?.[0]

    assert.ok(signature, 'the sheet no longer prints the signature this is about the box of')
    assert.match(signature, /max-height:\s*51pt/, '18 mm is 51 pt')
    assert.match(signature, /max-width:\s*156pt/, '55 mm is 156 pt')
  })
})

/**
 * A rounded corner on a table is drawn by the border model, not by the radius.
 *
 * `border-collapse: collapse` hands a table's borders to its cells, and `border-radius`
 * never reaches them: the fill rounds, the hairline stays square, and the two corners
 * disagree by the whole radius. Nothing about that shows in the markup — both declarations
 * are there and both are correct — and the sheet is read as a PDF, where the mismatch is
 * about the most visible thing on the payment panel.
 *
 * Stated over every table rather than over the one that has it today: the sheet is almost
 * entirely tables, `TABLE_RESET` collapses all of them, and the next panel the design
 * rounds would arrive with the same square hairline and the same silent markup.
 */
describe('a table the sheet rounds', () => {
  it('separates its borders, or the radius reaches only the fill', async () => {
    let html = await renderInvoiceSheetHtml({ invoice: anInvoice(true), qrCodeDataUrl: null })
    let offenders: string[] = []

    for (let table of html.match(/<table[^>]*>/g) ?? []) {
      let style = /style="([^"]*)"/.exec(table)?.[1] ?? ''

      if (!/border-radius:/.test(style)) continue
      if (!/(?:^|;)\s*border:/.test(style)) continue
      if (!/border-collapse:\s*separate/.test(style)) offenders.push(table)
    }

    assert.deepEqual(
      offenders,
      [],
      `a bordered table is rounded in the collapsed model:\n${offenders.join('\n')}`,
    )
  })
})

/**
 * The same square as above, now about how it is drawn rather than when — and it is the one
 * square on the sheet nobody can check against a real QR, because there is no code yet to
 * compare it with.
 *
 * It drifted once for exactly that reason: the template filled it and rounded it while the
 * drawing outlined it, and both looked deliberate. `27 Doklad - mezní stavy` 9d case 11 settles it — an
 * outline, square, with nothing between the border and the text, because a QR code is a
 * square of modules and its quiet zone lives inside its own edge.
 */
describe('the shape of that square', () => {
  it('is an outline with square corners and no padding', async () => {
    let draft: Invoice = {
      ...anInvoice(true),
      number: null,
      payment: 'bank',
      status: 'draft',
    }

    let html = await renderInvoiceSheetHtml({ invoice: draft, qrCodeDataUrl: null })
    /* The square and the cell inside it, and nothing after: the block below it is spaced
       from the band and would answer for a padding this square does not have. */
    let square = /<table[^>]*style="[^"]*78pt[^"]*"[^>]*>[\s\S]*?<\/table>/.exec(html)?.[0]

    assert.ok(square, 'the draft no longer draws the square this is about')
    assert.match(square, /border:\s*0\.75pt solid/, 'the outline is what marks the space')
    assert.match(
      square,
      /Doplní se při\s*<br\s*\/?>\s*vystavení/,
      'the promise is set over two lines, as 9d draws it',
    )
    assert.doesNotMatch(square, /border-radius/)
    assert.doesNotMatch(square, /background/, 'a filled block would cut the KONCEPT mark')
    assert.doesNotMatch(square, /padding/, 'the quiet zone belongs inside the code, not around it')
  })
})

/*
 * The strip is a claim about who issued the document, and the last of its three stages is
 * nothing at all: a draft has been issued by nobody, and a recurring invoice with no
 * appointed signer has no one to name. Both print neither the image nor the line, and
 * neither keeps the space — `Doklad 6e`, case 12, one rung further down.
 */
describe('when the signature strip stands at all', () => {
  it('prints the line on an issued document', async () => {
    let html = await renderInvoiceSheetHtml({ invoice: anInvoice(false), qrCodeDataUrl: null })

    assert.match(html, /Vystavila:/)
  })

  /* The draft carries the name of whoever wrote it, and the sheet must not read it: at issue
     the app overwrites that name, so printing it earlier prints something it knows may not
     hold. */
  it('prints nothing on a draft, though the draft has a name on it', async () => {
    let invoice = anInvoice(false)
    let draft = { ...invoice, issuedBy: 'Hana Vzorová', number: null, status: 'draft' as const }

    let html = await renderInvoiceSheetHtml({ invoice: draft, qrCodeDataUrl: null })

    /* Either form: what is being asserted is that no line stands, not which word it lost. */
    assert.doesNotMatch(html, /Vystavil/)
    assert.doesNotMatch(html, /alt="Podpis"/)
  })

  it('prints nothing when the document names nobody', async () => {
    let invoice = anInvoice(false)
    let unnamed = { ...invoice, issuedBy: '' }

    assert.doesNotMatch(
      await renderInvoiceSheetHtml({ invoice: unnamed, qrCodeDataUrl: null }),
      /Vystavil/,
    )
  })
})

/*
 * The one word on the sheet that has to agree with a person, and the reason it is a column
 * rather than a literal: the document keeps the form that was true when it was issued, so a
 * profile corrected next year cannot restate what somebody signed this one.
 */
describe('the word in front of the name', () => {
  it('prints the form the document carries', async () => {
    let invoice = anInvoice(false)

    assert.match(
      await renderInvoiceSheetHtml({ invoice, qrCodeDataUrl: null }),
      /Vystavila:<\/span> <b>Eva Vzorová/,
    )

    let his = await renderInvoiceSheetHtml({
      invoice: { ...invoice, issuedBy: 'Marek Vzorový', issuerLabel: 'Vystavil' },
      qrCodeDataUrl: null,
    })

    assert.match(his, /Vystavil:<\/span> <b>Marek Vzorový/)
    assert.doesNotMatch(his, /Vystavila/)
  })
})
