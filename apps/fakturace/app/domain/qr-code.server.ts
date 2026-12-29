import QRCode from 'qrcode'

import { documentHeading } from './document-name.ts'
import type { Invoice } from './invoice.ts'
import { variableSymbol } from './invoice.ts'
import type { Payment } from './spayd.ts'
import { buildShortPaymentDescriptor } from './spayd.ts'

/**
 * Renders the QR Platba square for an invoice.
 *
 * This is where the Apps Script version's 567-line hand-written ISO/IEC 18004
 * encoder — and its hand-assembled PNG writer, CRC-32 and all — collapse into a
 * dependency. Writing that by hand was forced by Apps Script having no npm; there
 * is no reason to carry it over.
 *
 * Error correction level M matches what the Apps Script encoder produced, so a
 * code printed by either version scans the same.
 */

const ERROR_CORRECTION_LEVEL = 'M' as const

/**
 * The payment described by an invoice, ready to encode.
 *
 * Only ever called for a document that has a number: the variable symbol comes from it —
 * the invoice's own, or the corrected invoice's on an increase — and a QR code that paid an
 * unidentifiable amount into the account is worse than no QR code at all. Callers check
 * first — `number` being null is why the preview renders the placeholder square instead.
 * The message names the document by its kind, so a payment for `ODD20260004` does not
 * arrive saying *FAKTURA*.
 *
 * The account comes from the invoice's own frozen issuer, not from today's settings.
 * A code built from live settings would send a reprint of a two-year-old invoice to
 * whatever account the association banks with now — the customer would be paying a
 * document that says one thing and scans as another.
 */
export function invoicePayment(invoice: Invoice): Payment {
  return {
    amount: invoice.total,
    dueDate: invoice.dueDate,
    iban: invoice.issuer.supplier.iban,
    message:
      invoice.number === null
        ? 'FAKTURA'
        : `${documentHeading(invoice).toUpperCase()} ${invoice.number}`,
    recipientName: invoice.issuer.supplier.name,
    variableSymbol: variableSymbol(invoice) ?? undefined,
  }
}

/**
 * SVG markup, for showing the code in the app.
 *
 * `margin: 0` because the surrounding layout supplies the quiet zone; a margin
 * baked into the image would be impossible to align against.
 */
export async function renderPaymentQrCodeSvg(invoice: Invoice): Promise<string> {
  return await QRCode.toString(buildShortPaymentDescriptor(invoicePayment(invoice)), {
    errorCorrectionLevel: ERROR_CORRECTION_LEVEL,
    margin: 0,
    type: 'svg',
  })
}

/**
 * A PNG `data:` URI, for embedding in the printable invoice.
 *
 * PNG rather than SVG, and a `data:` URI rather than a link to the SVG route, for
 * one reason: this document is what a PDF will eventually be rendered from. Google's
 * HTML-to-PDF converter resolves neither external images nor SVG — `testQrInPdf()`
 * in the Apps Script project established that a `data:` PNG is what survives it.
 */
export async function renderPaymentQrCodeDataUrl(invoice: Invoice): Promise<string> {
  return await QRCode.toDataURL(buildShortPaymentDescriptor(invoicePayment(invoice)), {
    errorCorrectionLevel: ERROR_CORRECTION_LEVEL,
    margin: 0,
    width: 320,
  })
}
