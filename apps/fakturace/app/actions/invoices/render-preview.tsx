import type { RemixNode } from 'remix/component'

import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { hasPaymentQrCode } from '../../domain/invoice.ts'
import { renderPaymentQrCodeDataUrl } from '../../domain/qr-code.server.ts'
import { type PageContext, repositoryOf } from '../page-context.ts'
import { renderInvoiceSheetHtml } from './invoice-document.server.tsx'
import { InvoicePreviewPage } from './invoice-preview.tsx'

/** Draws the invoice's preview, with the dialog asked for on it. */
export async function renderPreview(
  context: PageContext,
  invoice: Invoice,
  { dialog, status = 200 }: { dialog?: RemixNode; status?: number } = {},
): Promise<Response> {
  let { customerId } = invoice
  let customer = customerId === null ? null : await repositoryOf(context).getCustomer(customerId)

  return context.render(
    <InvoicePreviewPage
      customerDelivery={customer?.delivery ?? null}
      dialog={dialog}
      invoice={invoice}
      printOnArrival={dialog === undefined && context.url.searchParams.get('print') === '1'}
      sheetHtml={await renderInvoiceSheetHtml({
        invoice,
        // The code is on the screen where it is in the filed document.
        qrCodeDataUrl: hasPaymentQrCode(invoice) ? await renderPaymentQrCodeDataUrl(invoice) : null,
      })}
      today={today()}
    />,
    { status },
  )
}
