import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { createMemorySessionStorage } from 'remix/session-storage/memory'

import { createSeedState } from '../../../data/fixtures.server.ts'
import type { Customer } from '../../../domain/customer.ts'
import { formatDate, today } from '../../../domain/dates.ts'
import type { DocumentVersion } from '../../../domain/document-version.ts'
import type { Invoice, InvoiceEvent, InvoicePayment } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import { SCHEDULER } from '../../../domain/recurrence.ts'
import { INVOICE_SPREADSHEET } from '../../../domain/spreadsheet-source.ts'
import { namedAuthor } from '../../../domain/person.ts'
import { routes } from '../../../routes.ts'
import { internalNoteFrameName } from '../../../ui/invoice-actions.ts'
import { InvoiceDetailPage } from './component.tsx'
import { InternalNoteRow } from './internal-note-row.tsx'
import { renderPages } from '../../../test-middleware.server.ts'

/**
 * What the header says about splatnost, and what the band says about it running.
 *
 * `23 Obrazovka faktury` 7c makes the last part of the subtitle a **citation of the document**:
 * the same expression the sheet prints, so a cash invoice cannot read a date in the header
 * while its own PDF, one click away in Náhled, says `Při předání`. The band is the other
 * half — its sentence is about a term running, and where the document names no term there
 * is nothing to count.
 *
 * The stored `dueDate` is untouched by any of this. It still drives the overdue logic; it
 * simply stops being printed as a value the document does not carry.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

/**
 * The heading of a card, rather than the word in it.
 *
 * Each card on this page is titled with a single word, and several of those words are ones the
 * page also uses in prose — `Verze 1` on a row, `Záznamy nejde smazat` in a foot. A test about
 * where a card stands has to ask for the heading, or the prose answers it.
 */
function cardTitle(name: string): string {
  return `>${name}</h2>`
}

/**
 * An issued, unpaid, not-yet-late invoice — the one state that carries both the subtitle
 * and the band. The dates are set relative to today rather than taken from the fixture,
 * whose invoices are written to be overdue and would land this on the red band instead.
 */
function anIssuedInvoice(payment: InvoicePayment): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return {
    ...issued,
    dueDate: today().add({ days: 14 }),
    issueDate: today(),
    payment,
    payments: [],
    sentOn: null,
    sentVia: null,
    status: 'issued',
  }
}

async function pageFor(
  invoice: Invoice,
  customer: Customer | null = null,
  missing: readonly string[] = [],
  corrections: readonly Invoice[] = [],
  personNames: PersonNames = new Map(),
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

  router.get('/invoices/issued/x', (context) =>
    context.render(
      <InvoiceDetailPage
        corrections={corrections}
        customer={customer}
        editor={EDITOR}
        invoice={invoice}
        missing={missing}
        orgName="Vedneměsíčník, z. s."
        personNames={personNames}
        today={today()}
      />,
    ),
  )

  /* The note's frame asks for its own region while the page is rendering, and `render()`
     resolves a blocking frame through this router — so a probe that draws this page has to
     answer that address the way the controller does. */
  router.get('/invoices/issued/:id/note', (context) =>
    context.render(<InternalNoteRow invoice={invoice} />),
  )

  let response = await router.fetch(new Request('http://localhost/invoices/issued/x'))
  assert.equal(response.status, 200)

  return await response.text()
}

describe('what the invoice detail says about splatnost', () => {
  it('gives a transfer invoice its date', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))

    assert.match(html, /splatnost \d+\. \d+\. \d{4}/)
  })

  for (let payment of ['cash', 'card'] as const) {
    it(`says Při předání when the money changes hands — ${payment}`, async () => {
      let html = await pageFor(anIssuedInvoice(payment))

      assert.match(html, /splatnost Při předání/)
      assert.ok(
        !/splatnost \d+\. \d+\. \d{4}/.test(html),
        'the header still dates an invoice the sheet says has no date',
      )
    })
  }

  /*
   * The two halves of the band are separable on purpose: the heading and the action say
   * what to do, the sentence says why today. Only the sentence goes.
   */
  it('drops the countdown for an invoice settled at the counter, and keeps the band', async () => {
    let html = await pageFor(anIssuedInvoice('cash'))

    assert.ok(!html.includes('Splatnost už běží'), 'nothing runs on an invoice paid at handover')
    assert.ok(html.includes('Faktura je vystavená, odeslání není zaznamenané'))
    assert.ok(html.includes('aby na ní nezůstalo upozornění'), 'the band lost its other sentence')
    assert.ok(html.includes('Označit jako odeslanou mimo aplikaci'))
  })

  it('keeps the countdown where the document names a term', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))

    assert.ok(html.includes('Splatnost už běží'))
  })

  /* `7c`, after the copywriter: the button leads to `8b`'s record, where the route and the day are
     chosen — it no longer writes *poštou* by itself. */
  it('leads to the record on the send screen rather than writing a route itself', async () => {
    let invoice = anIssuedInvoice('bank')
    let html = await pageFor(invoice)

    assert.match(
      html,
      new RegExp(
        `<a href="${routes.invoices.compose.href({ id: invoice.id })}\\?action=record"[^>]*>Označit jako odeslanou mimo aplikaci<`,
      ),
    )
    assert.ok(!html.includes('name="via"'), 'the band still posts a route of its own')
  })
})

/*
 * `7c`, *Táž hlavička u faktury na papír — tři tvary pruhu*: paper counts no days until the handover
 * is recorded, and a printed invoice waits for *Předáno osobně*.
 */
describe('the band of a paper invoice', () => {
  function paper(payment: InvoicePayment, printedOn: Temporal.PlainDate | null): Invoice {
    return { ...anIssuedInvoice(payment), delivery: 'print', printedOn }
  }

  it('says the date stays on paper that was not printed, and names both ways it can have left', async () => {
    let invoice = paper('bank', null)
    let html = await pageFor(invoice)

    assert.ok(!html.includes('Splatnost už běží'), 'paper not handed over is counting days')
    assert.ok(html.includes('Faktura je vystavená, odeslání není zaznamenané'))
    assert.ok(
      html.includes(
        `Datum splatnosti zůstává ${formatDate(invoice.dueDate)}. Pokud už byl doklad předán nebo odeslán poštou, zaznamenejte to.`,
      ),
    )
    assert.ok(!html.includes('Předání dokladu není zaznamenané'), 'a plain Vystavit claims a print')
  })

  it('waits for Předáno osobně once it was printed, in place of the issued band', async () => {
    let invoice = paper('bank', today())
    let html = await pageFor(invoice)

    assert.ok(html.includes('Předání dokladu není zaznamenané'))
    assert.ok(
      html.includes(
        `Až doklad předáte, zaznamenejte to — datum splatnosti zůstává ${formatDate(invoice.dueDate)}.`,
      ),
    )
    assert.ok(html.includes('>Předáno osobně<'))
    assert.ok(!html.includes('Vytištěno'), 'the heading claims a print the app never saw')
    assert.ok(!html.includes('odeslání není zaznamenané'), 'two bands')
    assert.ok(!html.includes('Schovat'), 'the band can be hidden')
  })

  for (let payment of ['cash', 'card'] as const) {
    it(`splits the act into paid and bez platby, and drops the term — ${payment}`, async () => {
      let html = await pageFor(paper(payment, today()))

      assert.ok(html.includes('>Předáno osobně a zaplaceno<'))
      assert.ok(html.includes('— bez platby'))
      assert.match(html, /name="paid" type="radio" value="yes"/)
      assert.match(html, /name="paid" type="radio" value="no"/)
      assert.ok(!html.includes('datum splatnosti zůstává'), 'a term runs on money paid there')
    })
  }

  /*
   * `Vystavení a historie → Pruh stavu dokladu`: *„Akce pruhu je vždy secondary"* — the head keeps
   * *Vytisknout* as the one primary. A tone is a set of generated classes, so the primary's are
   * read off *Vytisknout* itself, less the ones the secondary *Náhled* beside it shares, and then
   * looked for in the band.
   */
  for (let payment of ['bank', 'cash'] as const) {
    it(`leaves Vytisknout the screen's one primary — ${payment}`, async () => {
      let html = await pageFor(paper(payment, today()))
      let classesOf = (label: string) =>
        html.match(new RegExp(`class="([^"]*)"[^>]*>${label}<`))?.[1].split(' ') ?? []
      let secondary = classesOf('Náhled')
      let accent = classesOf('Vytisknout').filter((name) => !secondary.includes(name))
      let from = html.indexOf('Předání dokladu není zaznamenané')
      let band = html.slice(from, html.indexOf('</form>', from))
      let controls = [...band.matchAll(/<(?:button|summary)\b[^>]*class="([^"]*)"/g)]

      assert.ok(accent.length > 0, 'no tone to tell the two apart')
      assert.ok(controls.length > 0, 'the band has no act')
      for (let [, names] of controls) {
        assert.ok(!accent.every((name) => names.split(' ').includes(name)), 'a primary in the band')
      }
    })
  }

  /* Paid ahead of the handover, there is nothing left for the press to record but the handover. */
  it('offers only Předáno osobně once the money is already in', async () => {
    let invoice = paper('cash', today())
    let settled: Invoice = {
      ...invoice,
      payments: [
        {
          actKey: null,
          amount: invoice.total,
          confirmed: true,
          id: 'p1',
          method: 'cash',
          on: today(),
        },
      ],
    }
    let html = await pageFor(settled)

    assert.ok(html.includes('>Předáno osobně<'))
    assert.ok(!html.includes('a zaplaceno'), 'a second, empty payment is offered')
  })

  it('makes Vytisknout the head’s act, never Předáno', async () => {
    let html = await pageFor(paper('bank', today()))

    assert.match(html, /href="[^"]*\/preview\?print=1"[^>]*>Vytisknout</)
  })
})

/**
 * The card of the doklad's own six fields.
 *
 * All three of these are design's, decided 14 Aug 2026 (`7l`). The card exists so the opened
 * version below it has something on the same screen to be read against, which is what makes its
 * **place** and its **dashes** properties rather than styling: a list of fields with rows missing
 * compares against nothing, and a block after the history is not beside the thing it explains.
 * The third is about a promise — a link on a one-off party's name would offer a page that will
 * never exist.
 */
/*
 * `7m` and `7n` draw the corrective document's own detail for the first time, and the head is
 * where it stopped calling itself what it is: *Opravný doklad ODD20260003*, and no splatnost —
 * `7j`, *„Doklad nemá splatnost, variabilní symbol ani QR kód"*.
 */
describe('the head of a corrective document', () => {
  /* A decrease, stored as one: the change below zero on the document and on its line. */
  function aCorrection(payment: InvoicePayment = 'bank'): Invoice {
    let invoice = anIssuedInvoice(payment)

    return {
      ...invoice,
      corrects: { id: 'i1', number: '20260013' },
      items: invoice.items.map((item) => ({
        ...item,
        total: -item.total,
        unitPrice: -item.unitPrice,
      })),
      number: 'ODD20260001',
      series: 'correction',
      total: -invoice.total,
    }
  }

  it('calls the document what it is, not a faktura', async () => {
    let html = await pageFor(aCorrection())

    assert.match(html, /<h1[^>]*>Opravný doklad ODD20260001</)
  })

  /* `7m`: the lines and the sum stand below zero, as on the sheet the customer holds. */
  it('states its amounts below zero, under Celkem k dobru', async () => {
    let html = await pageFor(aCorrection())

    assert.match(html, /Celkem k dobru[\s\S]{0,400}?\u2212\d/u)
    assert.ok(!html.includes('K úhradě'), 'the invoice word for the sum is still there')
  })

  /*
   * Both halves matter. A date would invite a payment on a document nobody pays, and `Při
   * předání` — what `dueDateOnDocument` answers off the payment method — would be the citation
   * of a panel the sheet does not print at all.
   */
  for (let payment of ['bank', 'cash'] as const) {
    it(`carries no splatnost, whichever way the original was paid — ${payment}`, async () => {
      let html = await pageFor(aCorrection(payment))

      assert.ok(!html.includes('splatnost'), 'the head dates a document that has no term')
    })
  }

  /*
   * `7n`, after the rework of 12 Sep: the date goes in the tag's quiet second line, the slot the
   * app already has for it. No third row in the head — the doklad prints the refund in the
   * totals and in the history as well, so a slot in the shell sixteen screens share bought
   * nothing.
   */
  it('says when the money went back, in the tag’s own second line', async () => {
    let refunded = { ...aCorrection(), refund: { actKey: null, on: today() } }

    let html = await pageFor(refunded)

    /* Two rows with two owners: the tag claims the state, the grey line describes the document.
       Order is what tells them apart in the markup — the tag stands on the heading's baseline. */
    assert.ok(html.includes(`Vráceno ${formatDate(today())}`), 'the doklad does not say it')
    assert.ok(
      html.indexOf('Vráceno') < html.indexOf('k faktuře'),
      'the description of the doklad came before the claim about its state',
    )
  })

  /* `7l`, 13 Sep 2026: the history does not name the invoice, so the card is the way to it. */
  it('names the corrected invoice first in its data, as a link to it', async () => {
    let html = await pageFor(aCorrection())
    let card = html.slice(html.indexOf(cardTitle('Údaje')), html.indexOf(cardTitle('Historie')))

    assert.match(
      card,
      /K faktuře<\/dt><dd class="num"><a href="\/invoices\/issued\/i1"[^>]*>20260013</,
    )
    assert.ok(card.indexOf('K faktuře') < card.indexOf('Odběratel'), 'the link is not first')
  })

  it('carries neither a term nor a note in its data', async () => {
    let html = await pageFor(aCorrection())
    let card = html.slice(html.indexOf(cardTitle('Údaje')), html.indexOf(cardTitle('Historie')))

    assert.ok(!card.includes('Splatnost'), 'a decrease is given a term')
    assert.ok(!card.includes('Poznámka na faktuře'), 'a corrective document is given a note')
  })

  /* A decrease asks for no payment, so its own number is no symbol to pay under. */
  it('names no variable symbol', async () => {
    let html = await pageFor(aCorrection())

    assert.ok(!html.includes('VS '), 'the Údaje card offers a symbol to pay a dobropis under')
  })

  /* `7o`: an increase prints its term, and still no note. */
  it('keeps the term of an increase in its data', async () => {
    let increase = { ...anIssuedInvoice('bank'), corrects: { id: 'i1', number: '20260013' } }

    let html = await pageFor({ ...increase, number: 'ODD20260002', series: 'correction' })
    let card = html.slice(html.indexOf(cardTitle('Údaje')), html.indexOf(cardTitle('Historie')))

    assert.ok(card.includes('Splatnost'))
    assert.ok(card.includes('K faktuře'))
    assert.ok(!card.includes('Poznámka na faktuře'))
  })

  /* `7o`: an increase is paid under the invoice it corrects. */
  it('names the corrected invoice as the symbol of an increase', async () => {
    let increase = { ...anIssuedInvoice('bank'), corrects: { id: 'i1', number: '20260013' } }

    let html = await pageFor({ ...increase, number: 'ODD20260002', series: 'correction' })

    assert.match(html, /VS\s*(<!-- -->)?\s*<span class="num">20260013</)
  })

  /* Until then the tag has nothing to add on this surface: the grey line describes the doklad. */
  it('leaves the tag bare while the refund is still owed', async () => {
    let html = await pageFor(aCorrection())

    assert.ok(!html.includes('Vráceno'), 'the doklad claims a refund nobody recorded')
  })

  /* Off `series`, so the one state that outranks it in the tag does not rename the document. */
  it('is still a corrective document once it is cancelled', async () => {
    let html = await pageFor({ ...aCorrection(), status: 'cancelled' })

    assert.match(html, /<h1[^>]*>Opravný doklad ODD20260001</)
  })
})

/* `7j`: the invoice keeps its state, and its head says what is still open on the other document. */
describe('the head of an invoice with an open corrective document', () => {
  it('says vrátit under the state while the refund is owed', async () => {
    let invoice = { ...anIssuedInvoice('bank'), id: 'i1', number: '20260013' }
    let decrease = {
      ...invoice,
      corrects: { id: 'i1', number: '20260013' },
      id: 'c1',
      number: 'ODD20260001',
      series: 'correction' as const,
      total: -invoice.total,
    }

    let html = await pageFor(invoice, null, [], [decrease])

    assert.match(html, /vrátit [^<]*· ODD20260001/)
  })
})

/* `7h`, `7j` and `7o`: the totals column holds only what changes this invoice's receivable. */
describe('the totals of an invoice', () => {
  function aPaidInvoice(): Invoice {
    let invoice = { ...anIssuedInvoice('bank'), id: 'i1', number: '20260013' }
    return {
      ...invoice,
      payments: [
        {
          actKey: null,
          amount: invoice.total,
          confirmed: true,
          id: 'p1',
          method: 'bank',
          on: today(),
        },
      ],
    }
  }

  function aCorrectionOf(invoice: Invoice, overrides: Partial<Invoice>): Invoice {
    return {
      ...invoice,
      corrects: { id: invoice.id, number: invoice.number ?? '' },
      id: 'c1',
      number: 'ODD20260001',
      payments: [],
      series: 'correction',
      ...overrides,
    }
  }

  it('is the sum to pay alone while nothing stands against it', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))

    assert.ok(html.includes('K úhradě'))
    assert.ok(!html.includes('Nezaplaceno'), 'a breakdown stands with nothing to break down')
  })

  it('deducts the payment and ends in Nezaplaceno', async () => {
    let html = await pageFor(aPaidInvoice())

    assert.ok(html.includes(`Zaplaceno ${formatDate(today())}`))
    assert.match(html, /Nezaplaceno<\/span>\s*<span[^>]*>0,00\s*Kč/u)
  })

  /* `7h`: *„klikatelný je popisek s datem, ne částka a ne celý řádek"*. */
  it('leads each payment’s date to its own card, and leaves the amount a figure', async () => {
    let paid = aPaidInvoice()
    let [whole] = paid.payments
    assert.ok(whole !== undefined)
    let invoice = {
      ...paid,
      payments: [
        { ...whole, amount: 100000, id: 'p1' },
        { ...whole, amount: whole.amount - 100000, id: 'p2' },
      ],
    }

    let html = await pageFor(invoice)

    for (let id of ['p1', 'p2']) {
      assert.match(
        html,
        new RegExp(
          `<a data-ask[^ ]* href="/invoices/issued/i1/payments/${id}/edit"[^>]*>Zaplaceno `,
        ),
      )
    }
    assert.doesNotMatch(html, /<a[^>]*payments[^>]*>[^<]*Kč/)
  })

  it('leaves the date a label on a written-off invoice', async () => {
    let invoice = {
      ...aPaidInvoice(),
      payments: aPaidInvoice().payments.map((payment) => ({ ...payment, amount: 1000 })),
      writeOff: { actKey: null, on: today(), reason: 'Odběratel v likvidaci' },
    }

    let html = await pageFor(invoice)

    assert.ok(html.includes(`Zaplaceno ${formatDate(today())}`))
    assert.doesNotMatch(html, /\/payments\/p1\/edit/)
  })

  it('carries a decrease as a row, and ends in what goes back or went back', async () => {
    let invoice = aPaidInvoice()
    let decrease = aCorrectionOf(invoice, { total: -invoice.total })

    let owed = await pageFor(invoice, null, [], [decrease])
    assert.ok(owed.includes('Opravný doklad ODD20260001'))
    assert.ok(owed.includes('K vrácení odběrateli'))

    let refunded = await pageFor(
      invoice,
      null,
      [],
      [{ ...decrease, refund: { actKey: null, on: today() } }],
    )
    assert.ok(refunded.includes(`Vráceno ${formatDate(today())}`))
    assert.ok(!refunded.includes('K vrácení odběrateli'))
  })

  /* `7j` and `7l`: the invoice's history names the document, the document's history does not. */
  it('names each corrective document in the invoice history, with a link', async () => {
    let invoice = aPaidInvoice()
    let decrease = aCorrectionOf(invoice, {
      history: [
        {
          amount: null,
          at: Temporal.Instant.from('2026-08-20T10:15+02:00'),
          by: namedAuthor('Marek Vzorový'),
          channel: null,
          detail: '',
          kind: 'issued',
          occurredOn: null,
          signer: null,
          versionNumber: null,
        },
      ],
      total: -invoice.total,
    })

    let html = await pageFor(invoice, null, [], [decrease])

    assert.match(
      html,
      new RegExp(
        `Vystaven opravný doklad\\s*<a href="[^"]*c1"[^>]*>ODD20260001</a>\\s*—\\s*${formatAmountWithCurrency(invoice.total).replace(/\s/gu, '\\s')}`,
        'u',
      ),
    )
  })

  it('names an unpaid increase apart from the sum, with a plus and a link', async () => {
    let invoice = aPaidInvoice()
    let increase = aCorrectionOf(invoice, { total: 3500_00 })

    let html = await pageFor(invoice, null, [], [increase])

    assert.match(html, /Nezaplaceno<\/span>\s*<span[^>]*>0,00\s*Kč/u)
    assert.match(html, /href="[^"]*c1"[^>]*>\s*Opravný doklad ODD20260001/)
    assert.ok(html.includes('· nezaplacený'))
    assert.ok(html.includes(`+${formatAmountWithCurrency(3500_00)}`))
  })
})

describe('the card of the doklad’s own data', () => {
  it('stands between the items and the history', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))

    assert.ok(
      html.indexOf(cardTitle('Položky')) < html.indexOf(cardTitle('Údaje')),
      'the card climbed above the items',
    )
    assert.ok(
      html.indexOf(cardTitle('Údaje')) < html.indexOf(cardTitle('Historie')),
      'the card sank below the history',
    )
  })

  it('says a dash where a field is empty, and keeps the row', async () => {
    let html = await pageFor({ ...anIssuedInvoice('bank'), note: '', orderNumber: '' })
    let card = html.slice(html.indexOf(cardTitle('Údaje')), html.indexOf(cardTitle('Historie')))

    assert.ok(card.includes('Objednávka'), 'the empty order number took its label with it')
    assert.ok(card.includes('Poznámka na faktuře'), 'the empty note took its label with it')
    assert.equal(card.split('—').length - 1, 2, 'one dash per empty field, and no row dropped')
  })

  it('makes the name a link only where there is a record behind it', async () => {
    let invoice = anIssuedInvoice('bank')
    let customer = createSeedState().customers.find(({ id }) => id === invoice.customerId)
    assert.ok(customer, 'the fixture invoice no longer belongs to a stored customer')

    let stored = await pageFor(invoice, customer)
    let oneOff = await pageFor({ ...invoice, customerId: null })

    assert.ok(
      stored.includes(`href="/customers/${customer.id}"`),
      'the name of a stored customer leads nowhere',
    )
    assert.ok(
      !oneOff.includes(`href="/customers/${customer.id}"`),
      'a one-off party was offered a card it does not have',
    )
    assert.ok(oneOff.includes(invoice.customer.name), 'the one-off party lost its name as well')
    assert.ok(!stored.includes('Karta odběratele'), 'the separate word for the link survived')
  })
})

/**
 * The card that lists what this document has been, and what is still fetchable.
 *
 * The split in the actions is the whole message — the current version has a file, an older
 * one has data nobody else holds — so what these pin is that neither row grows the other's
 * offer, and that the older row's data come off its own snapshot rather than off the doklad.
 */
describe('the versions of a document', () => {
  function aVersion(
    invoice: Invoice,
    versionNumber: number,
    overrides: Partial<DocumentVersion> = {},
  ) {
    return {
      createdAt: Temporal.Instant.from('2026-07-09T09:12+02:00'),
      createdBy: namedAuthor(EDITOR.displayName),
      fileId: 'drive-1',
      fileName: `faktura-${invoice.number}.pdf`,
      fileUrl: 'https://drive.example/drive-1',
      id: `dv${versionNumber}`,
      invoiceId: invoice.id,
      sha256: 'a'.repeat(64),
      sizeBytes: 86_016,
      snapshot: { ...invoice, versions: [] },
      versionNumber,
      ...overrides,
    } satisfies DocumentVersion
  }

  /** Two versions, the older one carrying a smaller total and no order number. */
  function withTwoVersions(): Invoice {
    let invoice = anIssuedInvoice('bank')
    let older = aVersion(invoice, 1, {
      id: 'dv1',
      snapshot: { ...invoice, orderNumber: '', total: 840_000, versions: [] },
    })

    return { ...invoice, orderNumber: 'OBJ-2026-114', versions: [older, aVersion(invoice, 2)] }
  }

  it('says nothing at all until something has been filed', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))

    assert.ok(!html.includes(cardTitle('Verze')), 'a document with no version has no card')
  })

  /*
   * `7l`: the card needs two versions to mean anything. One row would claim there is
   * something to compare on a document nothing has happened to, and its single PDF is
   * handed over by *Stáhnout PDF* in *Další akce* as it always was.
   */
  it('waits for a second version before listing any', async () => {
    let invoice = anIssuedInvoice('bank')
    let html = await pageFor({ ...invoice, versions: [aVersion(invoice, 1)] })

    assert.ok(!html.includes(cardTitle('Verze')))
  })

  it('offers the file on the current version and data on the older one', async () => {
    let html = await pageFor(withTwoVersions())

    assert.ok(html.includes(cardTitle('Verze')))
    assert.ok(html.includes('aktuální'))
    assert.ok(html.includes('Stáhnout PDF'), 'the current version has bytes to hand over')
    assert.ok(html.includes('Zobrazit'), 'the older version has data to show')
  })

  /*
   * The current row deliberately has no `Zobrazit`: its data are this very screen. One
   * `Stáhnout PDF` in the card, one `Zobrazit`, and neither row carrying both.
   */
  it('gives each row one offer, not two', async () => {
    let html = await pageFor(withTwoVersions())
    /* From the current version's tag to the older version's heading — one row, on its own.
       The tag is matched with its brackets because the word also stands in the card's lead. */
    let current = html.slice(html.indexOf('>aktuální<'), html.indexOf('Verze 1'))

    assert.ok(current.includes('Stáhnout PDF'), 'the current version has bytes to hand over')
    assert.ok(!current.includes('Zobrazit'), 'its data are this screen — there is nowhere to go')
    assert.ok(!html.slice(html.indexOf('Verze 1')).includes('Stáhnout PDF'))
  })

  /* The point of storing a snapshot: the older row shows what stood then, not what stands now. */
  it('reads the older version off its own snapshot', async () => {
    let html = await pageFor(withTwoVersions())

    assert.ok(
      html.includes(formatAmountWithCurrency(840_000)),
      'the older total is the one that was rendered',
    )
    assert.ok(html.includes('nahrazena verzí 2'))
  })

  /*
   * The card says once, above the list, what an older row can and cannot hand over. Inside the
   * panel that sentence would arrive after the choice it informs — and would say what the panel
   * is, which `Navigace a hlášky → Popover` forbids a component's own text to do.
   */
  it('explains the offer above the list and not again inside the panel', async () => {
    let html = await pageFor(withTwoVersions())
    /* Bounded at the end of the row, so the absence below is the panel's own and not a
       statement about everything that happens to come after it on the page. */
    let opened = html.indexOf('Data verze 1')
    let expansion = html.slice(opened, html.indexOf('</details>', opened))

    assert.ok(html.includes('Starší verze se zobrazí z údajů uložených v době, kdy vznikla.'))
    assert.ok(html.indexOf('Stáhnout jde jen aktuální') < html.indexOf('>aktuální<'))
    assert.ok(expansion.includes('K úhradě'), 'the panel is there to be looked in')
    assert.ok(!expansion.includes('Stáhnout'), 'the panel holds data, and offers nothing')
  })

  /*
   * `Navigace a hlášky → Oddělovač`: the line speaks only where it is the sole carrier of the
   * grouping, and here the words carry it — every row opens with *Verze N*. Four versions
   * would otherwise read three "separator" announcements that were not there before the rule
   * became an element.
   */
  it('draws a rule between rows and lets none of them be announced', async () => {
    let invoice = withTwoVersions()
    let [older, current] = invoice.versions
    assert.ok(older && current)
    let versions = [older, current, aVersion(invoice, 3), aVersion(invoice, 4)]
    let html = await pageFor({ ...invoice, versions })
    /* Bounded at the card, because the dialogs render after it and the remaining conversions
       put rules in two of their footers. Unbounded, that lands as a claim about versions. */
    let opened = html.indexOf(cardTitle('Verze'))
    let card = html.slice(opened, html.indexOf('</section>', opened))
    let rules = [...card.matchAll(/<hr[^>]*>/g)].map(([rule]) => rule)

    assert.equal(rules.length, 3, 'four versions stand apart at three places, not four')
    assert.ok(
      rules.every((rule) => rule.includes('aria-hidden="true"')),
      'a decorative rule that reaches the accessibility tree is one announcement per version',
    )
  })

  /*
   * `7l` gives the row one word that says which way it goes next, so both words ship and CSS
   * picks: the card has to work with no script, and it does that by carrying the open state's
   * word from the start rather than rewriting the row when it opens.
   */
  it('carries both halves of the toggle, each marked with the state it belongs to', async () => {
    let html = await pageFor(withTwoVersions())

    assert.ok(html.includes('<span data-when="closed">Zobrazit</span>'))
    assert.ok(html.includes('<span data-when="open">Skrýt</span>'))
  })

  /*
   * The word carries the mark the stylesheet takes the pointer off the rest of the row with,
   * so that an older row is clicked where the current one is — on its one offer, not anywhere
   * along its text. Without the mark the whole `<summary>` opens, which the rendered HTML
   * cannot show on its own.
   */
  it('marks the word as the only pointer target the row has', async () => {
    let html = await pageFor(withTwoVersions())

    assert.ok(html.includes('data-toggle'))
  })

  it('never fills a missing field from the document it sits on', async () => {
    let html = await pageFor(withTwoVersions())
    let expansion = html.slice(html.indexOf('Data verze 1'))

    assert.ok(
      !expansion.includes('OBJ-2026-114'),
      'version 1 had no order number and still has none',
    )
  })
})

/**
 * The row for a document filed before there was anywhere to record what the file was.
 *
 * `5c` draws this as the second form of the same row, and it is the common one rather than the
 * edge: name and size were not written down from the start, so most rows in an existing
 * database have neither. The two things it has to keep right pull in opposite directions —
 * say plainly that nothing was recorded, and still offer the file, because not knowing its
 * name has never stopped anybody downloading it.
 */
describe('a version filed before its name was recorded', () => {
  /* Both versions unnamed, which is what a document filed before the names were kept looks like —
     the columns did not exist, so no row of it has them. */
  function withUnnamedFile(): Invoice {
    let invoice = anIssuedInvoice('bank')
    let unnamed = (versionNumber: number) =>
      ({
        createdAt: Temporal.Instant.from('2026-07-09T09:12+02:00'),
        createdBy: namedAuthor(EDITOR.displayName),
        fileId: 'drive-1',
        fileName: null,
        fileUrl: 'https://drive.example/drive-1',
        id: `dv${versionNumber}`,
        invoiceId: invoice.id,
        sha256: 'a'.repeat(64),
        sizeBytes: null,
        snapshot: { ...invoice, versions: [] },
        versionNumber,
      }) satisfies DocumentVersion

    return { ...invoice, versions: [unnamed(1), unnamed(2)] }
  }

  it('says so instead of leaving the name blank', async () => {
    let html = await pageFor(withUnnamedFile())

    assert.ok(html.includes('soubor bez zaznamenaného jména'))
  })

  it('still hands the file over', async () => {
    let html = await pageFor(withUnnamedFile())

    assert.ok(html.includes('Stáhnout PDF'), 'not knowing the name is not a reason to withhold it')
  })

  /* The sentence replaces the name, not the whole line — an absent size draws nothing at all. */
  it('draws no size where none was recorded', async () => {
    let html = await pageFor(withUnnamedFile())
    let card = html.slice(html.indexOf(cardTitle('Verze')))

    assert.ok(!card.includes(' kB'))
    assert.ok(!card.includes(' MB'))
  })
})

/**
 * The internal note, which `7k` takes out of the body of the page.
 *
 * It is the one thing on the doklad that says nothing about the doklad — ours, never sent,
 * never printed — and standing under the items it read like a field of the invoice. What
 * these pin is that it left the body and that it is still reachable and still savable: a
 * panel nothing opens is worse than a field in the wrong place.
 */
describe('where the internal note is edited', () => {
  it('is no longer a field in the body of the page', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))
    /* Where it used to stand: under the items, between them and the history. */
    let body = html.slice(html.indexOf(cardTitle('Položky')), html.indexOf(cardTitle('Historie')))

    assert.ok(!body.includes('Interní poznámka'), 'the note left the document it is not part of')
    /* Twice on the whole page and nowhere else: the row in the head and the panel's own
       field label. Anything more means a copy was left behind. */
    assert.equal(html.split('Interní poznámka').length - 1, 2)
  })

  /*
   * The note is a region with an address of its own, which is what lets a save ask for the
   * sentence again instead of drawing it a second time in the browser. Two things have to
   * agree for that: the line above the region carries the frame's name — *„linka je horní
   * hrana toho kusu obrazovky, který se mění"* — and the panel is told the same name, or it
   * would reload the whole page from a screen that has a cheaper answer.
   */
  it('stands in a region of its own, and the panel knows which one', async () => {
    let invoice = anIssuedInvoice('bank')
    let html = await pageFor(invoice)
    let name = internalNoteFrameName(invoice.id)
    let head = html.slice(0, html.indexOf(cardTitle('Položky')))

    assert.ok(head.includes(`data-waiting-line="${name}"`), 'the region draws no line of its own')
    assert.equal(html.match(/data-waiting-line="internal-note-frame-/g)?.length, 1)
    assert.ok(html.includes(`"frame":"${name}"`), 'the panel was not told which region to reload')
  })

  it('is a popover the menu opens, with the form still in it', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))

    assert.ok(html.includes('popovertarget="internal-note-'), 'the row opens the panel')
    assert.match(html, /id="internal-note-[^"]+" popover/, 'and the panel is a popover')
    assert.match(html, /action="[^"]*\/note"/)
    assert.ok(html.includes('name="internalNote"'))
  })

  /* `7k` writes who cannot see it into the label, because that is what anybody typing
     here is asking. */
  it('says in the label that the customer never sees it', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))

    assert.ok(html.includes('odběratel ji nevidí'))
  })

  /*
   * Answered 13 Aug 2026: a note nobody can see is a feature that disappears by itself,
   * because what is not read stops being written. So the head shows it — and the row is the
   * button that opens the same panel, which is why there is still only one form on the page.
   */
  it('shows a saved note in the head, as the one way into the panel', async () => {
    let invoice = anIssuedInvoice('bank')
    let html = await pageFor({ ...invoice, internalNote: 'Volat Vzorové, platí až po komisi' })
    let head = html.slice(0, html.indexOf(cardTitle('Položky')))

    assert.ok(head.includes('Volat Vzorové, platí až po komisi'), 'the note is on the screen')

    /* Everything pointing at the panel, minus the one button inside it that closes it.
       One, not two: from 13 Aug the detail's menu no longer carries the item, because one
       field has one way in per surface. */
    let opens =
      html.split('popovertarget="internal-note-').length -
      html.split('popovertargetaction="hide"').length

    assert.equal(opens, 1, 'the row, and nothing else on this screen')
    assert.ok(!html.includes('interní poznámku</a>'), 'the menu item is the list’s, not this one')
    assert.equal(html.split('name="internalNote"').length - 1, 1, 'and one field behind it')
  })

  /*
   * Answered 13 Aug 2026, reversing the morning: the row stands on **every** doklad, empty
   * ones included. Two reasons — a note nobody can discover is a feature nobody uses, and a
   * popover whose trigger comes and goes drags the panel's own place into depending on the
   * state of the document.
   *
   * Empty is a field, not an invitation: a dash, and the word for what happens next on the
   * trigger rather than in the drawing.
   */
  it('stands empty too, with a dash and an offer to add one', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))
    let head = html.slice(0, html.indexOf(cardTitle('Položky')))

    assert.ok(head.includes('Interní poznámka'), 'the row stands on a doklad with no note')
    assert.match(
      head,
      /Interní poznámka<\/span> —/,
      'a dash where the text would be, and nothing else different',
    )
    assert.ok(html.includes('title="Přidat interní poznámku"'))
    assert.ok(!html.includes('title="Upravit interní poznámku"'))
  })
})

/**
 * The end of a history line, decided 14 Aug 2026 and given its shape on 16 Aug.
 *
 * *"Věta odpovídá na co, kdy a kdo; třetí odpověď stojí na konci řádku a je to údaj události,
 * ne pevná přípona."* The line has three zones in a fixed order —
 * `⟨sentence⟩ [— ⟨data⟩] [· ⟨actor⟩]` — and a mark opens the zone after it rather than standing
 * between two things, so the actor's mark never changes.
 */
describe('who a history line ends with', () => {
  /**
   * One string per entry, with the markup that sets the actor in soft ink taken out.
   *
   * Split before stripping, because the card is a grid rather than a list: every entry is
   * two sibling spans and the whole trail comes back as one line of text. The timestamp's
   * `num` is what starts each of them.
   */
  function historyOf(html: string): string[] {
    let start = html.indexOf(cardTitle('Historie'))
    let end = html.indexOf('Záznamy nejde smazat.', start)
    assert.ok(start !== -1 && end > start, 'the history card is not on the page')

    return html
      .slice(start, end)
      .split('class="num')
      .slice(1)
      .map((entry) => entry.slice(entry.indexOf('>') + 1).replace(/<[^>]+>/g, ''))
  }

  function anEvent(overrides: Partial<InvoiceEvent>): InvoiceEvent {
    return {
      amount: null,
      at: today().toZonedDateTime({ plainTime: '09:12', timeZone: TIME_ZONE }).toInstant(),
      by: namedAuthor('Eva Vzorová'),
      channel: null,
      detail: '',
      kind: 'issued',
      occurredOn: null,
      signer: null,
      versionNumber: null,
      ...overrides,
    }
  }

  async function historyFor(...history: InvoiceEvent[]): Promise<string> {
    return historyOf(await pageFor({ ...anIssuedInvoice('bank'), history })).join('\n')
  }

  /* The commonest line on the card, and the one the mark used to change on. */
  it('opens the actor with a middle dot even when nothing else is on the line', async () => {
    let card = await historyFor(anEvent({ kind: 'issued' }))

    assert.ok(card.includes('Vystaveno · Eva Vzorová'), card)
  })

  /* The channel belongs to the sentence and the address is the one datum after it, so the
     line spends its em dash on the address and its middle dot on the actor. */
  it('folds the channel into the sentence and ends on a middle dot', async () => {
    let card = await historyFor(
      anEvent({ channel: 'email', detail: 'ucetni@mesto.external.test', kind: 'sent' }),
    )

    assert.ok(card.includes('Odesláno e‑mailem — ucetni@mesto.external.test · Eva Vzorová'), card)
  })

  /* `5d`: paper handed across a desk is *Předáno osobně*, whichever button recorded it; by post
     the line stays *Odesláno poštou*. */
  it('writes an in-person send as a handover', async () => {
    let handedOver = await historyFor(
      anEvent({ channel: 'in-person', kind: 'sent', versionNumber: 1 }),
    )
    let posted = await historyFor(anEvent({ channel: 'post', kind: 'sent' }))

    assert.ok(handedOver.includes('Předáno osobně — verze 1 (PDF) · Eva Vzorová'), handedOver)
    assert.ok(posted.includes('Odesláno poštou · Eva Vzorová'), posted)
  })

  /*
   * `5d`'s *Předáno osobně* is the band's one press, said at the moment it happens — so the app
   * watched it and the line carries no *zaznamenáno ručně*. Only `8b`'s record branch is somebody
   * telling the history about a past act (`8b`, opraveno 22. 9. 2026).
   */
  it('leaves the band’s handover without the by-hand suffix', async () => {
    let card = await historyFor(anEvent({ channel: 'in-person', kind: 'sent' }))

    assert.ok(card.includes('Předáno osobně · Eva Vzorová'), card)
    assert.ok(!card.includes('zaznamenáno ručně'), card)
  })

  /*
   * The line the reminder has always had. A `reminded` entry carries a channel, and
   * folding it into the sentence the way a send does would silently reword this one — which no
   * drawing asked for, and which nothing else on the card would have caught.
   */
  it('leaves an app-sent reminder reading as it always did', async () => {
    let card = await historyFor(
      anEvent({ channel: 'email', detail: 'ucetni@mesto.external.test', kind: 'reminded' }),
    )

    assert.ok(card.includes('Odeslána upomínka — ucetni@mesto.external.test · Eva Vzorová'), card)
  })

  /*
   * `8b`, 21 Sep 2026: a record somebody made by hand says so, and says it the same way on
   * all three channels — what differs is how the record was made, not which way the paper went.
   */
  it('marks a record made by hand, and names the day only when it differs', async () => {
    let lastWeek = today().subtract({ days: 7 })

    let backdated = await historyFor(
      anEvent({ channel: 'post', kind: 'sent', occurredOn: lastWeek }),
    )
    let sameDay = await historyFor(
      anEvent({ channel: 'in-person', kind: 'sent', occurredOn: today() }),
    )

    assert.ok(
      backdated.includes(`Odesláno poštou — zaznamenáno ručně ${formatDate(today())}`),
      backdated,
    )
    assert.ok(sameDay.includes('Předáno osobně — zaznamenáno ručně ·'), sameDay)
    assert.ok(!sameDay.includes(`ručně ${formatDate(today())}`), 'the same day is said twice')
  })

  /* The one channel that has to say it is not ours: an *Odesláno e‑mailem* the app never sent
     would read as proof the customer has it (`8b`). */
  it('calls a hand-made e-mail odjinud, and a reminder Upomenuto', async () => {
    let elsewhere = await historyFor(
      anEvent({ channel: 'email', kind: 'sent', occurredOn: today() }),
    )
    let reminded = await historyFor(
      anEvent({ channel: 'email', kind: 'reminded', occurredOn: today() }),
    )
    let posted = await historyFor(
      anEvent({ channel: 'post', kind: 'reminded', occurredOn: today() }),
    )

    assert.ok(elsewhere.includes('Odesláno e‑mailem odjinud — zaznamenáno ručně'), elsewhere)
    assert.ok(reminded.includes('Upomenuto e‑mailem odjinud — zaznamenáno ručně'), reminded)
    assert.ok(posted.includes('Upomenuto poštou — zaznamenáno ručně'), posted)
  })

  /* `5c`: *Odesláno — verze 1 (PDF) na ucetni@…*. The version answers which document the
     customer holds, and `na` is what carries it into the address. */
  it('names the version the customer was given, before the address', async () => {
    let card = await historyFor(
      anEvent({
        channel: 'email',
        detail: 'ucetni@mesto.external.test',
        kind: 'sent',
        occurredOn: null,
        signer: null,
        versionNumber: 1,
      }),
    )

    assert.ok(
      card.includes('Odesláno e‑mailem — verze 1 (PDF) na ucetni@mesto.external.test · Eva'),
      card,
    )
  })

  /* The one class of line with no actor: a consequence, whose actor stands on the line of
     the act it followed. The sentence has already said PDF, so the version does not. */
  it('leaves the PDF line without an actor', async () => {
    let card = await historyFor(anEvent({ kind: 'documentVersioned', versionNumber: 1 }))

    assert.ok(card.includes('Vytvořeno PDF — verze 1'), card)
    assert.ok(!card.includes('Eva Vzorová'), 'a consequence claimed an actor of its own')
    assert.ok(!card.includes('·'), 'a line with no actor carried the actor’s mark')
  })

  /* The money came from the customer and a person only wrote it down, so the verb has to be
     there — but on the payment, not on the actor: *zapsal Eva Vzorová* would need *zapsala*
     for her, and nothing in this app inflects by a person's gender. Agreeing with `platba`
     costs nothing, because a payment is feminine whoever recorded it. */
  it('puts the verb on the payment, so the actor stays a name', async () => {
    let card = await historyFor(anEvent({ amount: 150000, detail: 'hotově', kind: 'paid' }))

    assert.match(card, /Zapsána platba 1.500,00.Kč — hotově · Eva Vzorová/)
  })

  /* Elsewhere the money is one datum among others, so it stands after the dash — and there is
     no verb at all, because nobody but whoever is at the app can put a payment back. */
  it('leaves a reversed payment’s figure after the dash', async () => {
    let card = await historyFor(anEvent({ amount: 4_500_000, kind: 'unpaid' }))

    assert.match(card, /Vráceno mezi nezaplacené — 45.000,00.Kč · Eva Vzorová/)
  })

  /* `Vystavení a historie → Historie`: an edit names the payment by its amount, or by the pair when the
     amount itself moved — never both. */
  it('writes an edited payment with its amount once', async () => {
    let dated = await historyFor(
      anEvent({ amount: 450000, detail: 'datum 28. 7. → 18. 7. 2026', kind: 'payment-edited' }),
    )
    let priced = await historyFor(
      anEvent({
        amount: null,
        detail: 'částka 45 000,00 → 4 500,00 Kč, datum 28. 7. → 18. 7. 2026',
        kind: 'payment-edited',
      }),
    )

    assert.match(
      dated,
      /Upravena platba 4.500,00.Kč — datum 28\. 7\. → 18\. 7\. 2026 · Eva Vzorová/,
    )
    assert.match(
      priced,
      /Upravena platba — částka 45 000,00 → 4 500,00 Kč, datum 28\. 7\. → 18\. 7\. 2026 · Eva Vzorová/,
    )
  })

  it('writes a removed payment in the shape of the one that recorded it', async () => {
    let card = await historyFor(
      anEvent({ amount: 450000, detail: 'převodem', kind: 'payment-removed' }),
    )

    assert.match(card, /Odebrána platba 4.500,00.Kč — převodem · Eva Vzorová/)
  })

  /* The check design asked for after this went in: no word in the card agrees with a person. */
  it('inflects no word by whoever did it', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))

    for (let line of historyOf(html)) {
      assert.ok(!/zapsala?\b/.test(line), `a gendered verb on a history line: ${line}`)
    }
  })

  /*
   * An actor need not be a person: *"u záznamu ze stroje jeho zdroj"* — the same slot that
   * holds *z bankovního výpisu*, so a prepositional phrase belongs in it. The instrumental
   * would claim a doer that does not exist: a rule is stored text and text issues nothing.
   */
  it('gives a plan’s invoice the rule it was written from', async () => {
    let card = await historyFor(anEvent({ by: SCHEDULER, kind: 'issued' }))

    assert.ok(card.includes('Vystaveno · podle pravidla opakování'), card)
    assert.ok(!/lánovač/.test(card), 'the app names no machine on a screen')
  })

  /* The day is on the row, and nobody here wrote the line down, so *zaznamenáno ručně* would be
     untrue of it. */
  it('gives an invoice of the old spreadsheet its source, with no hand behind it', async () => {
    let occurredOn = today().subtract({ days: 30 })
    let card = await historyFor(
      anEvent({ by: INVOICE_SPREADSHEET, kind: 'issued', occurredOn }),
      anEvent({ amount: 4500_00, by: INVOICE_SPREADSHEET, kind: 'paid', occurredOn }),
    )

    assert.ok(card.includes('Vystaveno · z původní tabulky faktur'), card)
    assert.match(card, /\d{4}Platba 4.500,00.Kč · z původní tabulky faktur/)
    assert.ok(!card.includes('ručně'), card)
  })

  /* *Vystaveno*, not *Vystavena*: the feminine agrees with `faktura`, and a corrective
     document has a history too. Where the sentence names its own subject it agrees with that
     instead, which is why *Koncept vytvořen* stays as it is. */
  it('keeps the sentence impersonal unless it names its own subject', async () => {
    let card = await historyFor(
      anEvent({ kind: 'cancelled' }),
      anEvent({ detail: 'odběratel zanikl', kind: 'written-off' }),
      anEvent({ kind: 'created' }),
    )

    assert.ok(card.includes('Stornováno · Eva Vzorová'), card)
    assert.ok(card.includes('Odepsáno jako nedobytné — odběratel zanikl · Eva Vzorová'), card)
    assert.ok(card.includes('Koncept vytvořen · Eva Vzorová'), card)
  })

  /* `07 Vystavení a historie` → *Historie*: a write-off has no document of its own, so once it is undone the
     line is all that says how much and why — both zones, a comma between them. */
  it('writes a write-off with its amount and reason, and its undoing with the amount', async () => {
    let card = await historyFor(
      anEvent({
        amount: 4400_00,
        detail: 'Odběratel v likvidaci / insolvenci',
        kind: 'written-off',
      }),
      anEvent({ amount: 4400_00, kind: 'restored' }),
    )

    assert.match(
      card,
      /Odepsáno jako nedobytné — 4.400,00.Kč, Odběratel v likvidaci \/ insolvenci · Eva Vzorová/,
    )
    assert.match(card, /Vrácen odpis — 4.400,00.Kč · Eva Vzorová/)
  })

  /**
   * The three checks design asked for on 16 Aug, all on the composed string and none of them
   * needing to know the kind of event.
   *
   * The third is the one that stops the problem coming back: while a name can be introduced by
   * an em dash, the next person to add an event kind can do it again without noticing.
   */
  it('keeps one mark to one job on every line', async () => {
    let lines = historyOf(await pageFor(anIssuedInvoice('bank')))

    assert.ok(lines.length >= 4, 'the seeded trail is too short to prove anything')
    for (let line of lines) {
      assert.equal(line.split('·').length - 1, 1, `not exactly one middle dot: ${line}`)
      assert.ok(
        line.lastIndexOf('·') > line.lastIndexOf('—'),
        `the actor’s mark is not the last one on the line: ${line}`,
      )
      assert.ok(line.split('—').length - 1 <= 1, `more than one em dash: ${line}`)
    }
  })
})

/**
 * `Zpětná vazba 9g`: the screen *"ohlásí předem vše, co ví z dat"*, and a refusal is a banner on
 * the redrawn screen rather than a page of its own. `Odběratel 1t` is the same case on the
 * customer's record, and gives the shape: what is missing, and the way to go and fix it.
 */
describe('the band on a koncept that cannot be issued yet', () => {
  function aDraft(): Invoice {
    return { ...anIssuedInvoice('bank'), number: null, status: 'draft' }
  }

  it('names every sentence it was handed, and counts them', async () => {
    let html = await pageFor(aDraft(), null, [
      'Vyplňte název odběratele.',
      'Faktura musí mít alespoň jednu položku.',
    ])

    assert.ok(html.includes('Fakturu nelze vystavit — 2 chyby'), 'the band does not count')
    assert.ok(html.includes('Vyplňte název odběratele.'))
    assert.ok(html.includes('Faktura musí mít alespoň jednu položku.'))
  })

  /* The band is not a dead end: 1t pairs the sentence with the way to act on it, and here
     the only place any of these is fixed is the form. */
  it('offers the way to the form', async () => {
    let draft = aDraft()
    let html = await pageFor(draft, null, ['Vyplňte popis položky.'])

    assert.ok(html.includes(routes.invoices.edit.href({ id: draft.id })), 'no way to the form')
  })

  it('says nothing at all once there is nothing missing', async () => {
    let html = await pageFor(aDraft())

    assert.ok(!html.includes('Fakturu nelze vystavit'), 'a complete koncept is told off anyway')
  })
})

/**
 * `7f`: the one grey card, because the tag *Nedobytná* cannot say that the document still stands.
 * The actor is a bare name as in history, and nothing tells the reader what to press.
 */
describe('the card on a written-off invoice', () => {
  function aWrittenOff(): Invoice {
    let invoice = anIssuedInvoice('bank')
    return {
      ...invoice,
      history: [
        {
          amount: invoice.total,
          at: today().toZonedDateTime({ plainTime: '15:02', timeZone: TIME_ZONE }).toInstant(),
          by: namedAuthor('Eva Vzorová'),
          channel: null,
          detail: 'Odběratel v likvidaci / insolvenci',
          kind: 'written-off',
          occurredOn: null,
          signer: null,
          versionNumber: null,
        },
      ],
      writeOff: { actKey: null, on: today(), reason: 'Odběratel v likvidaci / insolvenci' },
    }
  }

  it('says why and who, what the document still is, and what a payment does', async () => {
    let html = await pageFor(aWrittenOff())
    let text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

    assert.ok(text.includes('Pohledávka je odepsaná jako nedobytná'), 'the card is missing')
    assert.ok(
      text.includes(
        'Odběratel v likvidaci / insolvenci · Eva Vzorová. Doklad platí dál — nepočítá se do nezaplacených ani do upomínek. Pokud peníze přijdou, zapište platbu a odpis se sám vrátí.',
      ),
      text,
    )
    assert.doesNotMatch(text, /odepsal/)
  })

  it('stands on no other state', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))

    assert.ok(!html.includes('Pohledávka je odepsaná'), 'a card on an invoice nobody wrote off')
  })
})

/**
 * What the doklad's acts ask of the navigation.
 *
 * The client runtime writes the history entry from the URL a form posts to, and every act here
 * posts to `/invoices/issued/:id/<act>` — an address no screen is rendered at. So it pushes an
 * entry, and the `303` replaces that entry with wherever the act answered. For an act that
 * answers `toDetail` the reader never left, and the push leaves the doklad in the history
 * twice; `data-rmx-history="replace"` is the telling.
 *
 * **Two of the acts drawn here really do navigate**, and they must keep their own entry — the
 * step back out of the copy's form and out of the send screen is one somebody wants. They carry
 * `isDeparture`, and the pair of assertions below is what stops the surface's half of the
 * answer from being taken for the whole of it.
 *
 * The internal note is outside both. Its island posts by hand and never lets the runtime
 * navigate, so the attribute would decide nothing — see `internal-note-island`.
 */
describe('what the doklad asks of the navigation', () => {
  function actFormsOf(html: string): string[] {
    return [...html.matchAll(/<form[^>]*>/g)]
      .map(([tag]) => tag)
      .filter((tag) => /action="[^"]*\/invoices\/issued\/[^"]+\//.test(tag))
      .filter((tag) => !/action="[^"]*\/note"/.test(tag))
  }

  function formPostingTo(html: string, act: string): string {
    let form = actFormsOf(html).find((tag) => tag.includes(`/${act}"`))
    assert.ok(form, `the doklad drew no form posting to ${act}`)

    return form
  }

  /* Asserted over every form rather than over the acts drawn today: the menu changes with the
     state, and an act added later is exactly the one that would be missed. */
  it('replaces the entry on every act that answers the doklad', async () => {
    /* A printed paper invoice, because its band carries a form of its own: the issued band's act
       is a link to the send screen, which leaves nothing on a plain issued invoice to check. */
    let printed: Invoice = { ...anIssuedInvoice('bank'), delivery: 'print', printedOn: today() }
    let forms = actFormsOf(await pageFor(printed)).filter((tag) => !tag.includes('/duplicate"'))

    assert.ok(forms.length > 0, 'the doklad drew no act to check')
    for (let form of forms) assert.match(form, /data-rmx-history="replace"/, form)
  })

  /* The other half of the same fact: a doklad that repaints around the reader is
     not a screen they arrived at, so it does not open at the top. */
  it('keeps the reader where they were on every act that answers the doklad', async () => {
    let printed: Invoice = { ...anIssuedInvoice('bank'), delivery: 'print', printedOn: today() }
    let forms = actFormsOf(await pageFor(printed)).filter((tag) => !tag.includes('/duplicate"'))

    assert.ok(forms.length > 0, 'the doklad drew no act to check')
    for (let form of forms) assert.match(form, /data-rmx-reset-scroll="false"/, form)
  })

  it('leaves the entry alone where the act opens another screen', async () => {
    let copy = formPostingTo(await pageFor(anIssuedInvoice('bank')), 'duplicate')

    assert.ok(
      !copy.includes('data-rmx-history'),
      'Back out of the copy would skip the doklad it was made from',
    )
    assert.ok(
      !copy.includes('data-rmx-reset-scroll'),
      "the copy's form would open partway down, where the doklad was left",
    )
  })

  it('leaves it alone on Vystavit, whose landing the panel chooses', async () => {
    let draft: Invoice = { ...anIssuedInvoice('bank'), number: null, status: 'draft' }
    let issue = formPostingTo(await pageFor(draft), 'issue')

    assert.ok(
      !issue.includes('data-rmx-history'),
      'three of the four landings are not the doklad, so its entry has to stand',
    )
  })

  it('never reaches for push', async () => {
    let html = await pageFor(anIssuedInvoice('bank'))

    assert.ok(!html.includes('data-rmx-history="push"'))
  })
})
