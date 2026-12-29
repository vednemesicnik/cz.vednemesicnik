import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../../data/fixtures.server.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { renderInvoiceEmailBody } from './invoice-email-body.server.tsx'

/*
 * Payments cleared: the fixture is settled in full, and a settled invoice carries no QR
 * code (`9d` case 6), so a message about one would be testing the wrong thing. What this
 * file is about is a message that still asks for money.
 */
function anInvoice(overrides: Partial<Invoice> = {}): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return { ...issued, payments: [], ...overrides }
}

function render(invoice: Invoice, message = 'Dobrý den,\n\nposíláme fakturu.') {
  return renderInvoiceEmailBody({ invoice, message, title: `Faktura ${invoice.number}` })
}

/** The switch as it stood when the document was written — see `IssuingParty`. */
function withQr(invoice: Invoice, qrOnInvoice: boolean): Invoice {
  return { ...invoice, issuer: { ...invoice.issuer, qrOnInvoice } }
}

describe('the message the customer receives', () => {
  /*
   * `8a`'s reason, worth pinning: "účetní často platí bez otevření PDF." Somebody paying
   * from their banking app must not have to open an attachment to find what to type.
   */
  it('carries the figures needed to pay, in the body', async () => {
    let invoice = anInvoice()
    let html = await render(invoice)

    for (let part of ['Částka', 'Číslo účtu', 'Variabilní symbol', 'Splatnost']) {
      assert.ok(html.includes(part), `${part} is missing from the HTML`)
    }

    assert.ok(html.includes(invoice.number ?? ''), 'the variable symbol is the number')
  })

  /* Mail clients strip a stylesheet and ignore a background on `body`. */
  it('carries no stylesheet and no markup a mail client would drop', async () => {
    let html = await render(anInvoice())

    assert.ok(!html.includes('<style'), 'a stylesheet would be stripped')
    assert.ok(!html.includes('class='), 'a class without a stylesheet says nothing')
    assert.ok(html.includes('<table'), 'the layout is tables')
  })

  it('escapes what the person typed rather than letting it become markup', async () => {
    let html = await render(anInvoice(), 'Kotel <b>hoří</b> & prší')

    assert.ok(!html.includes('<b>hoří</b>'), 'the tag must not survive as markup')
    assert.ok(html.includes('&amp;') || html.includes('&#38;'), 'the ampersand is escaped')
  })
})

/*
 * The sentence is a claim about the attachment, so it may only appear when it is true —
 * the same facts the document draws the code from.
 */
describe('the line about the QR code', () => {
  it('is there when the document carries one', async () => {
    let html = await render(anInvoice())

    assert.ok(html.includes('QR kód'))
  })

  /* A corrective document asks for no money, so it has no code to point at. */
  it('is left out of a corrective document', async () => {
    let html = await render(anInvoice({ series: 'correction', total: -anInvoice().total }))

    assert.ok(!html.includes('QR kód'))
  })

  /* `9d` case 6: the attachment loses its code once the invoice is settled, so the
     sentence about it has to go the same way. */
  it('is left out when nothing is left to pay', async () => {
    let invoice = anInvoice()
    let settled = {
      ...invoice,
      payments: [
        {
          actKey: null,
          amount: invoice.total,
          confirmed: true,
          id: 'p1',
          method: 'bank' as const,
          note: '',
          on: invoice.issueDate,
        },
      ],
    }

    let html = await render(settled)

    assert.ok(!html.includes('QR kód'))
  })

  /*
   * `9a`'s switch as the document froze it. Read live instead, this sentence would promise
   * a code that a PDF rendered before somebody flipped the switch does not carry.
   */
  it('is left out when the document was written with the code off', async () => {
    let html = await render(withQr(anInvoice(), false))

    assert.ok(!html.includes('QR kód'))
  })
})

/*
 * `8a`: a line in a message is an invitation, so an account number under an amount paid at
 * the counter reads as "send it". The sheet keeps all three coordinates — its panel is a
 * grid read by habit — and the message keeps the amount, the method and the sentence.
 */
describe('the message on an invoice paid at the counter', () => {
  it('keeps the amount and the method, and drops what nobody would send', async () => {
    let html = await render(anInvoice({ payment: 'cash', payments: [] }))

    for (let part of ['Částka', 'Způsob úhrady', 'Hotově']) {
      assert.ok(html.includes(part), `${part} is missing from the HTML`)
    }

    for (let part of ['Číslo účtu', 'Variabilní symbol', 'Splatnost']) {
      assert.ok(!html.includes(part), `${part} is still in the HTML`)
    }
  })

  it('carries the sentence the sheet carries, and its own half after it', async () => {
    let html = await render(anInvoice({ payment: 'card', payments: [] }))

    for (let part of [
      'Částka se platí platební kartou při předání.',
      'není kam ani proč posílat platbu.',
    ]) {
      assert.ok(html.includes(part), `${part} is missing from the HTML`)
    }
  })

  it('leaves the message about a transfer as it was', async () => {
    let html = await render(anInvoice())

    assert.ok(html.includes('Číslo účtu') && html.includes('Splatnost'))
    assert.ok(!html.includes('při předání'), 'a transfer claims the money changed hands')
  })
})

/*
 * `8a`: the non-breaking hyphen is typesetting, and the HTML body is a typeset block 600 px
 * wide, so it keeps the one in its own invitation to reply.
 */
describe('the invitation to reply', () => {
  it('is set with a non-breaking hyphen', async () => {
    let html = await render(anInvoice())

    assert.ok(
      html.includes('stačí odpovědět na tento e‑mail.'),
      'the invitation to reply is set with U+2011',
    )
  })
})

describe('who the message says we are', () => {
  /*
   * Off the frozen issuer, not off today's settings: re-sending a two-year-old invoice
   * has to say what that invoice said.
   */
  it('takes the footer from the document, not from the current settings', async () => {
    let invoice = anInvoice()
    let html = await render({
      ...invoice,
      issuer: {
        ...invoice.issuer,
        supplier: { ...invoice.issuer.supplier, registration: 'Zapsáno kdysi' },
      },
    })

    assert.ok(html.includes('Zapsáno kdysi'))
  })

  /* The design is explicit that this sentence goes for a VAT payer. */
  it('leaves out the VAT sentence when the issuer has none', async () => {
    let invoice = anInvoice()
    assert.ok((await render(invoice)).includes('plátci'), 'the fixture carries the sentence')

    let html = await render({ ...invoice, issuer: { ...invoice.issuer, vatNote: '' } })

    assert.ok(!html.includes('plátci'))
  })

  it('leaves out the register line when the legal form has none', async () => {
    let invoice = anInvoice()
    let html = await render({
      ...invoice,
      issuer: {
        ...invoice.issuer,
        supplier: { ...invoice.issuer.supplier, registration: '' },
      },
    })

    assert.ok(!html.includes('rejstříku'))
  })
})
