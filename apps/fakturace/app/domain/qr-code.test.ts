import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../data/fixtures.server.ts'
import {
  invoicePayment,
  renderPaymentQrCodeDataUrl,
  renderPaymentQrCodeSvg,
} from './qr-code.server.ts'
import { buildShortPaymentDescriptor } from './spayd.ts'

const REFERENCE = Temporal.PlainDate.from('2026-07-28')

/**
 * An invoice that has a number, which is what the QR code needs: the number is the
 * variable symbol, and a code paying an unidentifiable amount into the account is
 * worse than no code at all.
 */
function anInvoice() {
  let invoice = createSeedState(REFERENCE).invoices.find(
    (candidate) => candidate.status === 'sent' && candidate.number !== null,
  )
  assert.ok(invoice !== undefined, 'the fixture set must contain a sent invoice')
  return invoice
}

describe('invoicePayment', () => {
  it('maps the invoice onto the payment fields', () => {
    let invoice = anInvoice()

    let payment = invoicePayment(invoice)

    assert.equal(payment.amount, invoice.total)
    assert.equal(payment.iban, invoice.issuer.supplier.iban)
    assert.equal(payment.recipientName, invoice.issuer.supplier.name)
    // The invoice number doubles as the variable symbol — that is what makes
    // matching a bank payment to an invoice a plain equality check.
    assert.equal(payment.variableSymbol, invoice.number)
    assert.equal(payment.message, `FAKTURA ${invoice.number}`)
    assert.equal(payment.dueDate, invoice.dueDate)
  })

  /* `7o`: an increase is paid under the invoice it corrects, and the message names the document
     it pays rather than calling it a faktura. */
  it('pays a corrective document that raises the invoice under the invoice number', () => {
    let invoice = anInvoice()
    let increase = {
      ...invoice,
      corrects: { id: invoice.id, number: '20260014' },
      number: 'ODD20260004',
      series: 'correction' as const,
      total: 3500_00,
    }

    let descriptor = buildShortPaymentDescriptor(invoicePayment(increase))

    assert.match(descriptor, /\*X-VS:20260014\*/)
    assert.match(descriptor, /\*MSG:OPRAVNY DOKLAD ODD20260004$/)
  })

  it('produces a descriptor the bank can read', () => {
    let invoice = anInvoice()
    let descriptor = buildShortPaymentDescriptor(invoicePayment(invoice))

    assert.match(descriptor, /^SPD\*1\.0\*/)
    assert.match(descriptor, /\*ACC:CZ3303000000000123456789\*/)
    assert.match(descriptor, new RegExp(`\\*X-VS:${invoice.number}\\*`))
  })
})

describe('rendering', () => {
  it('renders SVG for the app', async () => {
    let svg = await renderPaymentQrCodeSvg(anInvoice())

    assert.match(svg, /^<svg /)
    assert.match(svg, /viewBox="0 0 \d+ \d+"/)
  })

  /* The printable invoice needs a self-contained PNG — see qr-code.server.ts. */
  it('renders a PNG data URI for the printable invoice', async () => {
    let dataUrl = await renderPaymentQrCodeDataUrl(anInvoice())

    assert.match(dataUrl, /^data:image\/png;base64,/)

    let bytes = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64')
    assert.deepEqual(
      [...bytes.subarray(0, 8)],
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      'must be a real PNG',
    )
  })

  it('refuses to render without an IBAN', async () => {
    let invoice = anInvoice()
    let withoutIban = {
      ...invoice,
      issuer: { ...invoice.issuer, supplier: { ...invoice.issuer.supplier, iban: '' } },
    }

    await assert.rejects(() => renderPaymentQrCodeSvg(withoutIban), /bez IBANu/)
  })

  /*
   * The reason the account moved off `Settings`. A reprint has to scan as the document
   * reads — pay the account the invoice was written against, not the one the
   * association banks with today.
   */
  it('pays the account the invoice was issued against, not the current one', async () => {
    let invoice = anInvoice()
    let moved = {
      ...invoice,
      issuer: {
        ...invoice.issuer,
        supplier: { ...invoice.issuer.supplier, iban: 'CZ9999000000009999999999' },
      },
    }

    assert.equal(invoicePayment(moved).iban, 'CZ9999000000009999999999')
    assert.equal(invoicePayment(invoice).iban, invoice.issuer.supplier.iban)
  })
})
