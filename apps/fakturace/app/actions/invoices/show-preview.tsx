import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import { hasPaymentQrCode } from '../../domain/invoice.ts'
import { renderPaymentQrCodeDataUrl } from '../../domain/qr-code.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { renderInvoiceSheetHtml } from './invoice-document.server.tsx'
import { invoiceNotFound } from './invoice-not-found.ts'
import { InvoicePreviewPage } from './invoice-preview.tsx'

export const showPreview = createAction(routes.invoices.preview, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    /* Only for the bar's `Zapamatovat` row, which is drawn against what the card says
       today — the invoice's own copy cannot answer whether the two still agree. */
    let customer =
      invoice.customerId === null ? null : await repository.getCustomer(invoice.customerId)

    return context.render(
      <InvoicePreviewPage
        customerDelivery={customer?.delivery ?? null}
        invoice={invoice}
        printOnArrival={context.url.searchParams.get('print') === '1'}
        sheetHtml={await renderInvoiceSheetHtml({
          invoice,
          // The screen shows what the PDF carries, so it asks the same predicate the
          // filed document does — see `hasPaymentQrCode`.
          qrCodeDataUrl: hasPaymentQrCode(invoice)
            ? await renderPaymentQrCodeDataUrl(invoice)
            : null,
        })}
        today={today()}
      />,
    )
  },
})
