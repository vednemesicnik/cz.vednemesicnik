import { renderToString } from 'remix/component/server'

import { signatureDataUrl } from '../../data/signature-storage.server.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { hasPaymentQrCode } from '../../domain/invoice.ts'
import { renderPaymentQrCodeDataUrl } from '../../domain/qr-code.server.ts'
import type { InvoiceSheetProps } from './invoice-sheet.tsx'
import { InvoiceSheetDocument } from './invoice-sheet.tsx'

/**
 * The sheet as a string, for the two callers that need one rather than a response: the
 * PDF converter below, and the preview screen, which hands it to an `<iframe srcdoc>`.
 *
 * **Escaping is one layer.** The renderer escapes the invoice's text into HTML here, and
 * escapes this string again when it lands in the `srcdoc` attribute. Escaping it a third
 * time by hand yields `&amp;amp;` on the paper; escaping the `<` gives an empty frame.
 *
 * **The doctype is load-bearing.** Every response the app sends gets one from the
 * framework; a string does not, and without it a browser lays the document out in quirks
 * mode — where a `<table>` does not inherit `font-size` from outside itself. The sheet is
 * almost entirely tables, so the items, the rounding rows and the carried totals would set
 * at the browser default rather than at the 10 pt the column asks for, and
 * `invoice-sheet-pages.ts` would be measuring a document nobody renders.
 */
export function renderInvoiceSheetHtml(props: InvoiceSheetProps): Promise<string> {
  return renderToString(<InvoiceSheetDocument {...props} />).then(
    (html) => `<!DOCTYPE html>${html}`,
  )
}

/**
 * The invoice as one self-contained HTML document.
 *
 * `InvoicePdf.render()` has always wanted an HTML string and nothing produced one, so
 * the whole PDF path sat behind this one missing step. This is it: the same template
 * the preview screen draws, rendered to markup instead of to a response.
 *
 * ## Self-contained is the requirement, not a nicety
 *
 * Google's converter fetches nothing — no stylesheet, no font, no image. Everything
 * the document needs therefore travels inside the string, and the two things that are
 * URLs on screen have to become bytes here:
 *
 * - the **QR code**, already a `data:` URI on screen because the same argument applies
 *   to a browser printing the page,
 * - the **signature**, which is a route the browser can cache and the converter cannot
 *   resolve at all — see `docs/signature.md`.
 *
 * The screen's chrome cannot reach this document at all — it is a different document, and
 * the toolbar lives on the one framing it — so `pdf` decides nothing but where the
 * signature comes from.
 *
 * ## Why a missing signature is not an error
 *
 * `signatureDataUrl` answers null when the key names bytes that are no longer on disk
 * — a restored database without `db/blobs/`, most likely. The document then prints the
 * issuer's name without the image above it, which is what an invoice looked like
 * before anyone uploaded a signature. Refusing to render would be the worse answer:
 * it would block issuing over a decoration.
 */
export async function renderInvoiceDocumentHtml(invoice: Invoice): Promise<string> {
  let signature = invoice.issuer.signature

  let [qrCodeDataUrl, signatureUrl] = await Promise.all([
    /*
     * Deliberately a predicate over the document rather than a parameter. It was a
     * parameter once, and the recurrence scheduler — the caller with no settings to hand
     * — silently got the default and printed the code on every standing-order invoice
     * while a person's obeyed the switch.
     */
    hasPaymentQrCode(invoice) ? renderPaymentQrCodeDataUrl(invoice) : null,
    signature === null ? null : signatureDataUrl(signature.key),
  ])

  return renderInvoiceSheetHtml({
    invoice,
    pdf: { signatureDataUrl: signatureUrl },
    qrCodeDataUrl,
  })
}
