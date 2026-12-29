import { createContextKey, type Middleware } from 'remix/router'

import type { InvoicePdf } from '../gas/invoice-pdf.server.ts'

/**
 * Read with `context.get(Documents)`, or the `context.documents` shorthand. No default value:
 * reading it before `loadDocuments()` has run fails loudly.
 */
export const Documents = createContextKey<InvoicePdf>()

/** Puts the service that files the invoices' PDFs on the request context. */
export function loadDocuments(
  pdf: InvoicePdf,
): Middleware<{ key: typeof Documents; property: 'documents'; value: InvoicePdf }> {
  return (context, next) => {
    context.set(Documents, pdf)
    return next()
  }
}
