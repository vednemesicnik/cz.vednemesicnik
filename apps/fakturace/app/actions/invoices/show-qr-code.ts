import { createAction } from 'remix/router'

import { renderPaymentQrCodeSvg } from '../../domain/qr-code.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { invoiceNotFound } from './invoice-not-found.ts'

/**
 * The QR code on its own, as SVG, for showing in the app. The printable
 * invoice embeds a PNG `data:` URI instead — see qr-code.server.ts.
 */
export const showQrCode = createAction(routes.invoices.qrCode, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null || invoice.number === null) return invoiceNotFound()

    return new Response(await renderPaymentQrCodeSvg(invoice), {
      headers: {
        // The payment never changes once the invoice is issued, and the URL
        // carries the id, so this is safe to cache hard.
        'Cache-Control': 'private, max-age=3600',
        'Content-Type': 'image/svg+xml; charset=utf-8',
      },
    })
  },
})
